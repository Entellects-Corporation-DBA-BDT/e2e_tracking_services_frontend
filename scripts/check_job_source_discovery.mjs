// Public-source check. No resumes, accounts or submissions. --fallback uses paid OpenAI search.
import fs from "node:fs/promises";
import { discoverSource } from "../automation/job-agent/discovery.mjs";
import { launchBrowser, searchSource } from "../automation/job-agent/browser.mjs";
const sources = JSON.parse(
  await fs.readFile(new URL("../src/features/jobAgent/sources.json", import.meta.url), "utf8")
);
const args = process.argv.slice(2),
  withFallback = args.includes("--fallback"),
  resume = args.includes("--resume"),
  ids = args.filter((x) => !x.startsWith("--"));
const role = process.env.JOB_AGENT_TEST_ROLE || "Full Stack Developer";
if (!ids.length) ids.push(...sources.map((s) => s.id));
if (ids.some((id) => !sources.some((s) => s.id === id))) throw Error("Unknown source ID.");
const browser = await launchBrowser();
let results = [],
  cursor = 0;
const output = new URL(
  "../.server-audit/job-source-discovery" + (withFallback ? "-fallback" : "") + ".json",
  import.meta.url
);
if (resume) {
  try {
    const previous = JSON.parse(await fs.readFile(output, "utf8"));
    if (previous.role === role) results = previous.results;
  } catch {}
  for (let i = ids.length - 1; i >= 0; i--)
    if (results.some((x) => x.sourceId === ids[i])) ids.splice(i, 1);
}
let writes = Promise.resolve();
async function save() {
  const text = JSON.stringify(
    { checkedAt: new Date().toISOString(), role, results: [...results] },
    null,
    2
  );
  writes = writes.then(() => fs.writeFile(output, text));
  await writes;
}
async function work() {
  while (cursor < ids.length) {
    const id = ids[cursor++],
      source = sources.find((s) => s.id === id);
    let value;
    try {
      const result = await (withFallback ? discoverSource : searchSource)(browser, source, role);
      value = {
        sourceId: id,
        state: result.state,
        count: result.jobs.length,
        method: result.method,
        message: result.message,
        pagesChecked: result.pagesChecked,
        pageLimitReached: result.pageLimitReached,
        checkedDetails: result.checkedDetails,
        checkedAt: new Date().toISOString(),
        jobs: result.jobs.map((x) => ({
          id: x.id,
          title: x.title,
          url: x.url,
          company: x.company,
          location: x.location,
        })),
        titles: result.jobs.slice(0, 3).map((x) => x.title),
      };
    } catch (e) {
      value = { sourceId: id, state: "needs_attention", count: 0, message: e.message };
    }
    results.push(value);
    console.log(JSON.stringify(value));
    await save();
  }
}
try {
  await Promise.all([work(), work()]);
} finally {
  await browser.close();
}
