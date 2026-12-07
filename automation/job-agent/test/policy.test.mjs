import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {
  allowedUrl,
  publicAddress,
  validateRun,
  duplicateKey,
  validateSelection,
  canSubmit,
} from "../policy.mjs";
import { Store } from "../store.mjs";
import { structured } from "../ai.mjs";
const source = { id: "test", hosts: ["jobs.example.com"] };
const body = {
  candidate: { name: "Synthetic Candidate", email: "candidate@example.test" },
  resumeText: "Synthetic resume with Java development and database engineering experience.",
  role: "Java Developer",
  sourceIds: ["test"],
  authorized: true,
  preferences: {
    location: "",
    authorization: "US work authorization verified",
    minimumScore: 60,
    arrangement: "any",
    employment: "any",
    sponsorship: "not_required",
    mode: "prepare",
  },
};
test("only exact approved HTTPS job hosts are accepted", () => {
  assert.equal(
    allowedUrl("https://jobs.example.com/job/1", source),
    "https://jobs.example.com/job/1"
  );
  for (const url of [
    "http://jobs.example.com/",
    "https://jobs.example.com.evil.test/",
    "https://user:pass@jobs.example.com/",
    "https://jobs.example.com:8443/",
    "file:///secret",
  ])
    assert.equal(allowedUrl(url, source), null);
});
test("private, loopback and metadata addresses are blocked", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.2",
    "169.254.169.254",
    "172.16.1.2",
    "192.168.1.1",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ])
    assert.equal(publicAddress(address), false, address);
  assert.equal(publicAddress("8.8.8.8"), true);
});
test("candidate authority and preferences are required, arbitrary sources rejected", () => {
  assert.equal(validateRun(body, [source]).candidate.email, "candidate@example.test");
  assert.throws(() => validateRun({ ...body, authorized: false }, [source]));
  assert.throws(() => validateRun({ ...body, sourceIds: ["private-server"] }, [source]));
  assert.throws(() =>
    validateRun({ ...body, preferences: { ...body.preferences, mode: "invent" } }, [source])
  );
});
test("tracking URLs and candidate email casing do not bypass duplicate protection", () => {
  assert.equal(
    duplicateKey(" CANDIDATE@example.test ", "https://jobs.example.com/1?utm_source=email"),
    duplicateKey("candidate@example.test", "https://jobs.example.com/1")
  );
});
test("sample resumes cannot enable live automatic applications", () => {
  const run = validateRun(
    {
      ...body,
      resumeText: "DEMONSTRATION RESUME - FICTIONAL CANDIDATE\n" + body.resumeText,
      preferences: { ...body.preferences, mode: "auto" },
    },
    [source]
  );
  assert.equal(run.synthetic, true);
  assert.equal(run.preferences.mode, "prepare");
  assert.equal(
    canSubmit(
      run,
      { description: "Job" },
      { resumeText: "Resume", eligible: true },
      {
        enabled: true,
        verifiedAt: "today",
        submitSelector: "#submit",
        confirmationSelector: "#receipt",
        confirmationText: "ok",
        fields: [{}],
      }
    ),
    false
  );
});
test("tailored evidence must be unique valid original resume lines", () => {
  assert.deepEqual(validateSelection([1, 0], ["Original A", "Original B"]), [
    "Original B",
    "Original A",
  ]);
  for (const ids of [[-1], [2], [0, 0], ["0"], []])
    assert.throws(() => validateSelection(ids, ["A", "B"]));
});
test("automatic submission requires known answers and a verified adapter", () => {
  const run = { authorized: true, preferences: body.preferences },
    job = { description: "A real description" },
    application = { resumeText: "Resume", eligible: true },
    adapter = {
      enabled: true,
      verifiedAt: "2026-11-17",
      submitSelector: "#submit",
      confirmationSelector: "#receipt",
      confirmationText: "Received",
      fields: [{ selector: "#name", answer: "name" }],
    };
  assert.equal(canSubmit(run, job, application, adapter), true);
  assert.equal(canSubmit(run, job, application, { ...adapter, enabled: false }), false);
  assert.equal(
    canSubmit(
      { ...run, preferences: { ...run.preferences, sponsorship: "unspecified" } },
      job,
      application,
      adapter
    ),
    false
  );
  assert.equal(canSubmit(run, job, { ...application, eligible: false }, adapter), false);
});
test("encrypted runs are owner-isolated and interrupted submissions are not retried", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-job-test-"));
  try {
    const store = new Store(directory, crypto.randomBytes(32).toString("hex"));
    await store.init();
    const run = {
      ...body,
      id: crypto.randomUUID(),
      owner: "7",
      state: "searching",
      applications: [{ jobId: "1", state: "submitting" }],
    };
    await store.save(run);
    const bytes = await fs.readFile(store.location("7", run.id));
    assert.equal(bytes.includes(Buffer.from("candidate@example.test")), false);
    await assert.rejects(() => store.read("8", run.id), /not found/);
    await assert.rejects(() => store.read("7", "../../secret"));
    await store.recover();
    const recovered = await store.read("7", run.id);
    assert.equal(recovered.state, "interrupted");
    assert.equal(recovered.applications[0].state, "uncertain");
    await store.claimSubmission("a".repeat(64));
    await assert.rejects(() => store.claimSubmission("a".repeat(64)), /already attempted/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
test("OpenAI requests keep secrets server-side, disable storage and handle incomplete/refused responses", async () => {
  const before = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL };
  process.env.OPENAI_API_KEY = "synthetic-test-key";
  process.env.OPENAI_MODEL = "synthetic-model";
  try {
    const fetcher = async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      const value = JSON.parse(options.body);
      assert.equal(value.store, false);
      assert.equal(value.text.format.strict, true);
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [{ content: [{ type: "output_text", text: '{"ok":true}' }] }],
        }),
      };
    };
    assert.deepEqual(await structured("instructions", {}, {}, fetcher), { ok: true });
    await assert.rejects(
      () =>
        structured("i", {}, {}, async () => ({
          ok: true,
          json: async () => ({ status: "incomplete" }),
        })),
      /did not complete/
    );
    await assert.rejects(
      () =>
        structured("i", {}, {}, async () => ({
          ok: true,
          json: async () => ({ status: "completed", output: [{ content: [{ type: "refusal" }] }] }),
        })),
      /could not process/
    );
  } finally {
    for (const [name, value] of [
      ["OPENAI_API_KEY", before.key],
      ["OPENAI_MODEL", before.model],
    ])
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  }
});

test("removing a saved run respects ownership and preserves submission locks", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-remove-test-"));
  try {
    const store = new Store(directory, crypto.randomBytes(32).toString("hex"));
    await store.init();
    const id = crypto.randomUUID();
    await store.save({
      id,
      owner: "7",
      candidate: { name: "Synthetic" },
      state: "ready",
      applications: [],
    });
    await store.claimSubmission("b".repeat(64));
    await assert.rejects(() => store.remove("8", id), /not found/);
    await store.remove("7", id);
    await assert.rejects(() => store.read("7", id), /not found/);
    await assert.rejects(() => store.claimSubmission("b".repeat(64)), /already attempted/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
