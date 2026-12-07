import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { Store } from "./store.mjs";
import { allowedUrl, canSubmit, duplicateKey, UserError, validateRun } from "./policy.mjs";
import { analyzeResume, prepareResume } from "./ai.mjs";
import { discoverRelatedSource, searchProfile } from "./related-search.mjs";
import { launchBrowser, submitApplication } from "./browser.mjs";
const sourcesPath = await fs
  .access(new URL("./sources.json", import.meta.url))
  .then(() => new URL("./sources.json", import.meta.url))
  .catch(() => new URL("../../src/features/jobAgent/sources.json", import.meta.url));
const sources = JSON.parse(await fs.readFile(sourcesPath, "utf8"));
const token = process.env.JOB_AGENT_TOKEN || "";
if (token.length < 32) throw Error("JOB_AGENT_TOKEN must contain at least 32 random characters.");
const store = new Store(process.env.JOB_AGENT_DATA_DIR, process.env.JOB_AGENT_ENCRYPTION_KEY);
await store.init();
await store.recover();
const adapters = process.env.JOB_AGENT_ADAPTERS_FILE
  ? JSON.parse(await fs.readFile(process.env.JOB_AGENT_ADAPTERS_FILE, "utf8"))
  : {};
for (const [id, adapter] of Object.entries(adapters)) {
  const source = sources.find((s) => s.id === id);
  if (!source) throw Error("Unknown adapter source.");
  if (adapter.hosts) {
    if (
      !Array.isArray(adapter.hosts) ||
      adapter.hosts.some((x) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(x))
    )
      throw Error("Adapter hosts must be exact public DNS names.");
    source.hosts = [...new Set([...source.hosts, ...adapter.hosts])];
  }
  if (adapter.searchUrl) {
    if (!allowedUrl(adapter.searchUrl, source))
      throw Error("Adapter search URL must use an approved host.");
    source.url = adapter.searchUrl;
  }
}
const jobsQueue = [],
  activeRuns = new Map(),
  locks = new Set();
let working = false,
  mutating = false;
const running = new Set(["queued", "analyzing", "searching"]);
const safeError = (e) =>
  e instanceof UserError
    ? e.message
    : "The worker could not complete this step. Check browser availability or the source adapter.";
function enqueue(key, task) {
  locks.add(key);
  jobsQueue.push({ key, task });
  drain();
}
async function drain() {
  if (working) return;
  working = true;
  while (jobsQueue.length) {
    const { key, task } = jobsQueue.shift();
    try {
      await task();
    } catch {
      console.error("Job Agent task failed; no candidate data logged.");
    } finally {
      locks.delete(key);
      activeRuns.delete(key);
    }
  }
  working = false;
}
async function prepare(run, job) {
  let application = run.applications.find((x) => x.jobId === job.id);
  if (!application) {
    application = { jobId: job.id };
    run.applications.push(application);
  }
  application.state = "preparing";
  application.updatedAt = new Date().toISOString();
  await store.save(run);
  try {
    Object.assign(application, await prepareResume(run, job), {
      state: "prepared",
      message:
        "Resume highlights use verbatim evidence from the original resume. Full original text is preserved.",
    });
    if (!application.eligible)
      application.message =
        "Preparation complete. Needs attention: " +
        (application.needsAttention.join("; ") ||
          "Check match threshold, work authorization and sponsorship preferences.");
  } catch (e) {
    application.state = "needs_attention";
    application.message = safeError(e);
  }
  application.updatedAt = new Date().toISOString();
  await store.save(run);
  return application;
}
async function submit(browser, run, job, application) {
  const source = sources.find((s) => s.id === job.sourceId),
    adapter = adapters[source.id];
  if (!canSubmit(run, job, application, adapter)) {
    application.state = "needs_attention";
    application.message =
      "Submission requires verified candidate answers, matching preferences and a tested source adapter.";
    await store.save(run);
    return;
  }
  application.state = "submitting";
  application.updatedAt = new Date().toISOString();
  await store.save(run);
  try {
    const receipt = await submitApplication(browser, source, job, run, application, adapter, {
      beforeSubmit: () => {
        if (run.cancelled) throw new UserError("Run cancelled before submission.");
        return store.claimSubmission(duplicateKey(run.candidate.email, job.url));
      },
    });
    application.receipt = receipt;
    application.state = "submitted";
    application.message = "The website confirmed this application.";
  } catch (e) {
    application.state = e.submissionAttempted ? "uncertain" : "needs_attention";
    application.message = e.submissionAttempted
      ? "The submission was attempted but no confirmation was received. Verify on the website; automatic retry is blocked."
      : safeError(e);
  }
  application.updatedAt = new Date().toISOString();
  await store.save(run);
}
async function executeSearch(run) {
  const key = run.owner + ":" + run.id;
  activeRuns.set(key, run);
  let browser;
  try {
    if (run.cancelled) {
      run.state = "cancelled";
      return;
    }
    run.state = "analyzing";
    await store.save(run);
    run.analysis = await analyzeResume(run);
    run.role = run.role || run.analysis.roles[0];
    run.searchProfile = searchProfile(run);
    if (run.cancelled) {
      run.state = "cancelled";
      return;
    }
    browser = await launchBrowser();
    run.state = "searching";
    await store.save(run);
    let sourceCursor = 0,
      jobBytes = 0;
    run.activeSourceIds = [];
    async function searchNext() {
      while (sourceCursor < run.sourceIds.length && !run.cancelled) {
        const sourceId = run.sourceIds[sourceCursor++],
          source = sources.find((s) => s.id === sourceId);
        run.activeSourceIds.push(sourceId);
        await store.save(run);
        let result;
        try {
          result = await discoverRelatedSource(browser, source, run, adapters[sourceId], () =>
            Boolean(run.cancelled)
          );
        } catch (e) {
          result = { jobs: [], state: "needs_attention", message: safeError(e) };
        }
        run.activeSourceIds = run.activeSourceIds.filter((id) => id !== sourceId);
        run.sourceResults.push({
          sourceId,
          state: result.state,
          message: result.message,
          jobCount: result.jobs.length,
          method: result.method,
          queries: result.queries,
          checkedDetails: result.checkedDetails,
          pagesChecked: result.pagesChecked,
          pageLimitReached: result.pageLimitReached,
          postingDateFilter: "any",
          indexedLinks: result.indexedLinks,
          checkedAt: new Date().toISOString(),
        });
        for (const job of result.jobs) {
          if (!run.jobs.some((x) => x.id === job.id)) {
            const bytes = Buffer.byteLength(JSON.stringify(job));
            if (run.jobs.length >= 300 || jobBytes + bytes > 8000000) {
              run.jobLimitReached = true;
              continue;
            }
            jobBytes += bytes;
            job.submissionSupported = Boolean(
              adapters[sourceId]?.enabled && adapters[sourceId]?.verifiedAt
            );
            run.jobs.push(job);
          }
        }
        await store.save(run);
      }
    }
    // Two isolated browser contexts search in parallel; resume preparation/submission stays serialized.
    const parallelSources = process.env.JOB_AGENT_SOURCE_CONCURRENCY === "1" ? 1 : 2;
    await Promise.all(Array.from({ length: parallelSources }, () => searchNext()));
    run.jobs.sort((a, b) => (b.matchedSkills?.length || 0) - (a.matchedSkills?.length || 0));
    const finishedState = run.sourceResults.some((x) => x.state !== "complete")
      ? "partial"
      : "ready";
    run.state = run.cancelled ? "cancelled" : "preparing";
    await store.save(run);
    // Prepare the first ten verified listings automatically. Additional listings can be prepared individually.
    for (const job of run.jobs.filter((job) => job.description).slice(0, 10)) {
      if (run.cancelled) break;
      const application = await prepare(run, job);
      if (run.preferences.mode === "auto" && application.eligible && !run.cancelled)
        await submit(browser, run, job, application);
    }
    run.state = run.cancelled ? "cancelled" : finishedState;
  } catch (e) {
    run.state = "failed";
    run.error = safeError(e);
  } finally {
    run.activeSourceIds = [];
    if (run.cancelled) run.state = "cancelled";
    await store.save(run);
    if (browser) await browser.close();
  }
}
const summary = (run) => ({
  id: run.id,
  candidateName: run.candidate.name,
  state: run.state,
  updatedAt: run.updatedAt,
});
const response = (res, status, data) => {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
};
async function body(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (Buffer.byteLength(text) > 600000)
      throw new UserError("Request exceeds the 600 KB limit.", 413);
  }
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new UserError("Invalid JSON.");
  }
}
function authorized(req) {
  const supplied = String(req.headers.authorization || "");
  const expected = "Bearer " + token;
  return (
    supplied.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  );
}
const server = http.createServer(async (req, res) => {
  let mutation = false;
  try {
    if (req.method === "POST") {
      if (mutating)
        throw new UserError("Another workspace change is in progress. Retry shortly.", 409);
      mutating = true;
      mutation = true;
    }
    if (!authorized(req))
      return response(res, 401, { success: false, message: "Worker authentication required." });
    const owner = String(req.headers["x-e2e-user"] || "");
    if (!/^[1-9]\d{0,9}$/.test(owner))
      throw new UserError("Verified recruiter identity required.", 401);
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (req.method === "GET" && pathname === "/status")
      return response(res, 200, {
        success: true,
        data: {
          workerReady: true,
          aiReady: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL),
          sources: sources.map((x) => ({
            id: x.id,
            submissionSupported: Boolean(adapters[x.id]?.enabled && adapters[x.id]?.verifiedAt),
          })),
          version: 1,
        },
      });
    if (req.method === "GET" && pathname === "/runs")
      return response(res, 200, { success: true, data: await store.list(owner) });
    if (req.method === "POST" && pathname === "/runs") {
      if (locks.size >= 10 || [...locks].some((x) => x.startsWith(owner + ":")))
        throw new UserError(
          "A run is already active for this recruiter. Wait or stop it before starting another.",
          409
        );
      const runs = await store.list(owner);
      if (runs.length >= 100)
        throw new UserError(
          "Workspace run limit reached. Ask your administrator to archive old runs.",
          409
        );
      const input = validateRun(await body(req), sources);
      if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL)
        throw new UserError("Configure OpenAI on the worker before starting.", 503);
      const run = {
        ...input,
        id: crypto.randomUUID(),
        owner,
        state: "queued",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sourceResults: [],
        jobs: [],
        applications: [],
      };
      await store.save(run);
      response(res, 201, { success: true, data: run });
      activeRuns.set(owner + ":" + run.id, run);
      enqueue(owner + ":" + run.id, () => executeSearch(run));
      return;
    }
    const match = pathname.match(/^\/runs\/([-a-f0-9]{36})(?:\/(prepare|submit|cancel|delete))?$/);
    if (!match) throw new UserError("Route not found.", 404);
    const [, id, action] = match,
      key = owner + ":" + id;
    const run = activeRuns.get(key) || (await store.read(owner, id));
    if (req.method === "GET" && !action) return response(res, 200, { success: true, data: run });
    if (req.method !== "POST" || !action) throw new UserError("Route not found.", 404);
    if (action === "delete") {
      if (
        locks.has(key) ||
        running.has(run.state) ||
        ["preparing", "submitting"].includes(run.state) ||
        (run.applications || []).some((x) => ["preparing", "submitting"].includes(x.state))
      )
        throw new UserError(
          "Stop the run and wait for its current step to finish before removing it.",
          409
        );
      await store.remove(owner, id);
      activeRuns.delete(key);
      return response(res, 200, { success: true, data: { id, removed: true } });
    }
    if (action === "cancel") {
      run.cancelled = true;
      run.state = "cancelled";
      await store.save(run);
      return response(res, 200, { success: true, data: run });
    }
    if (locks.has(key) || running.has(run.state))
      throw new UserError("This run is busy. Wait for the current step to finish.", 409);
    const input = await body(req),
      job = run.jobs.find((x) => x.id === input.jobId);
    if (!job || !job.description) throw new UserError("A verified job description is required.");
    const existing = run.applications.find((x) => x.jobId === job.id);
    if (["submitted", "submitting", "uncertain"].includes(existing?.state))
      throw new UserError(
        "This application has already been attempted. Check its confirmation.",
        409
      );
    if (action === "submit" && !canSubmit(run, job, existing, adapters[job.sourceId]))
      throw new UserError(
        "This job needs verified preferences and an enabled, tested source adapter before submission.",
        409
      );
    run.cancelled = false;
    if (action === "prepare") {
      const current = existing || { jobId: job.id };
      if (!existing) run.applications.push(current);
      current.state = "preparing";
    } else existing.state = "submitting";
    await store.save(run);
    response(res, 202, { success: true, data: run });
    activeRuns.set(key, run);
    enqueue(key, async () => {
      activeRuns.set(key, run);
      if (run.cancelled) return;
      if (action === "prepare") await prepare(run, job);
      else {
        let browser;
        try {
          browser = await launchBrowser();
          await submit(browser, run, job, existing);
        } catch (e) {
          existing.state = "needs_attention";
          existing.message = safeError(e);
          await store.save(run);
        } finally {
          if (browser) await browser.close();
        }
      }
    });
  } catch (e) {
    if (!res.headersSent) response(res, e.status || 500, { success: false, message: safeError(e) });
  } finally {
    if (mutation) mutating = false;
  }
});
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.listen(Number(process.env.JOB_AGENT_PORT) || 8787, "127.0.0.1", () =>
  console.log("Job Agent listening on loopback. Private gateway authentication required.")
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    server.close();
    process.exit(0);
  });
