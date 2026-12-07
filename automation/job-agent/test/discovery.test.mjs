import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { citedJobLinks, indexedJobLinks, discoverSource } from "../discovery.mjs";
import { feedLinks } from "../browser.mjs";
import { searchConfig, detailUrl, relevantTitle } from "../search-config.mjs";
const source = {
  id: "fixture",
  name: "Test portal",
  url: "https://jobs.example.test/jobs",
  hosts: ["jobs.example.test"],
};
test("all 26 registered portals have search settings and approved landing URLs", () => {
  const bundled = new URL("../sources.json", import.meta.url);
  const sources = JSON.parse(
    fs.readFileSync(
      fs.existsSync(bundled)
        ? bundled
        : new URL("../../../src/features/jobAgent/sources.json", import.meta.url),
      "utf8"
    )
  );
  assert.equal(sources.length, 26);
  assert.equal(new Set(sources.map((s) => s.id)).size, 26);
  for (const s of sources) {
    assert.ok(Object.hasOwn(searchConfig, s.id), s.id);
    assert.ok(s.hosts.includes(new URL(s.url).hostname));
  }
});
test("indexed discovery accepts only cited official detail URLs, deduplicates and excludes landing pages", () => {
  const data = {
    output: [
      {
        type: "web_search_call",
        action: {
          sources: [
            { url: source.url },
            { url: "http://jobs.example.test/job/1" },
            { url: "https://evil.test/job/1" },
            { url: "https://jobs.example.test/job/1?utm_source=search" },
          ],
        },
      },
      {
        type: "message",
        content: [
          {
            text: "https://jobs.example.test/job/invented",
            annotations: [
              { type: "url_citation", url: "https://jobs.example.test/job/1" },
              { type: "url_citation", url: "https://jobs.example.test/job/2", title: "Developer" },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    citedJobLinks(data, source).map((x) => x.url),
    ["https://jobs.example.test/job/1", "https://jobs.example.test/job/2"]
  );
  assert.equal(detailUrl("https://jobs.example.test/job-search"), false);
  assert.equal(detailUrl("https://jobs.example.test/jobs/all/full-stack-developer"), false);
  assert.equal(detailUrl("https://jobs.example.test/us/en/extjob/FULL-STACK-DEVELOPER-123/"), true);
  assert.equal(relevantTitle("Senior Full-Stack Developer", "Full Stack Developer"), true);
  assert.equal(
    relevantTitle("Placement & Career Services Developer", "Full Stack Developer"),
    false
  );
  assert.equal(relevantTitle("Business Development Manager", "Full Stack Developer"), false);
  assert.equal(relevantTitle("Senior Business Systems Analyst", "Business Analyst"), true);
  assert.equal(relevantTitle("Financial Analyst", "Business Analyst"), false);
});
test("public feed links reject foreign hosts and only derive observed Oracle detail URLs", () => {
  const links = feedLinks(
    {
      data: [
        { title: "Developer", jobUrl: "/job/12" },
        { title: "Developer", url: "https://evil.test/job/1" },
        { title: "Marketing", url: "/about" },
      ],
    },
    source
  );
  assert.deepEqual(links, [{ title: "Developer", url: "https://jobs.example.test/job/12" }]);
  const phenom = feedLinks(
    { title: "Full Stack Developer", jobSeqNo: "TEST123" },
    { ...source, id: "cai", url: "https://jobs.example.test/us/en/search-results" }
  );
  assert.equal(phenom[0].url, "https://jobs.example.test/us/en/job/TEST123/Full-Stack-Developer");
});
test("fallback retrieves originals and never promotes search citations or snippets to job descriptions", async () => {
  let calls = 0;
  const result = await discoverSource(null, source, "Developer", {}, () => false, {
    direct: async (_b, _s, _r, adapter) => {
      calls++;
      return adapter.discoveryUrls
        ? { jobs: [], message: "Unreadable", state: "needs_attention" }
        : { jobs: [], message: "Blocked", state: "needs_attention" };
    },
    indexed: async () => [{ url: "https://jobs.example.test/job/1", title: "Developer" }],
  });
  assert.equal(calls, 2);
  assert.deepEqual(result.jobs, []);
  assert.equal(result.indexedLinks, 1);
  assert.match(result.message, /no descriptions were invented/);
});
test("fallback skips paid search after direct results or cancellation", async () => {
  const deps = {
    direct: async () => ({ jobs: [{ id: "1" }], state: "complete" }),
    indexed: async () => {
      throw Error("Should not call provider");
    },
  };
  assert.equal(
    (await discoverSource(null, source, "Developer", {}, () => false, deps)).jobs.length,
    1
  );
  assert.deepEqual(
    (
      await discoverSource(null, source, "Developer", {}, () => true, {
        ...deps,
        direct: async () => ({ jobs: [] }),
      })
    ).jobs,
    []
  );
});
test("indexed search uses only public role/source context and safely reports provider failures", async () => {
  const oldKey = process.env.OPENAI_API_KEY,
    oldModel = process.env.OPENAI_MODEL;
  process.env.OPENAI_API_KEY = "synthetic-test-key";
  process.env.OPENAI_MODEL = "synthetic-model";
  try {
    await assert.rejects(
      () =>
        indexedJobLinks(source, "Developer", async (_url, options) => {
          const body = JSON.parse(options.body);
          assert.equal(body.store, false);
          assert.match(body.input, /regardless of posting date/);
          assert.match(body.input, /Do not restrict to today/);
          assert.match(body.input, /site:jobs.example.test/);
          assert.equal(body.tools[0].type, "web_search");
          return { ok: false, status: 429 };
        }),
      /HTTP 429/
    );
  } finally {
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = oldModel;
  }
});
