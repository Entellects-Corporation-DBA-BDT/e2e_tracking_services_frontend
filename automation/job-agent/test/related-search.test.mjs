import test from "node:test";
import assert from "node:assert/strict";
import { searchProfile, jobSkillEvidence, discoverRelatedSource } from "../related-search.mjs";
import { analyzeResume } from "../ai.mjs";
const run = {
  role: "Java Developer",
  resumeText: "Built services using Java, SQL and React.",
  analysis: {
    roles: ["Java Developer", "Backend Engineer", "Software Engineer"],
    skills: ["Java", "SQL", "React", "Invented Skill"],
  },
};
test("search plan retains selected role and adds a bounded related role grounded in resume analysis", () => {
  assert.deepEqual(searchProfile(run), {
    queries: ["Java Developer", "Backend Engineer"],
    skills: ["Java", "SQL", "React"],
  });
});
test("skill evidence uses actual description text and respects token boundaries", () => {
  const evidence = jobSkillEvidence(
    { title: "JavaScript Developer", description: "React applications with SQL." },
    searchProfile(run)
  );
  assert.deepEqual(evidence.matchedSkills, ["SQL", "React"]);
  assert.equal(evidence.skillCoverage, 67);
});
test("related searches merge duplicate jobs and retain skill explanations", async () => {
  let calls = 0;
  const result = await discoverRelatedSource(
    null,
    {},
    run,
    {},
    () => false,
    async (_b, _s, role) => {
      calls++;
      return {
        state: "complete",
        message: "Readable",
        jobs: [{ id: "one", title: "Backend Engineer", description: "Java and SQL services." }],
        checkedDetails: 1,
      };
    }
  );
  assert.equal(calls, 2);
  assert.equal(result.jobs.length, 1);
  assert.deepEqual(result.jobs[0].discoveryRoles, ["Java Developer", "Backend Engineer"]);
  assert.deepEqual(result.jobs[0].matchedSkills, ["Java", "SQL"]);
});
test("cancellation prevents further related-role searches", async () => {
  const result = await discoverRelatedSource(
    null,
    {},
    run,
    {},
    () => true,
    async () => {
      throw Error("must not search");
    }
  );
  assert.equal(result.jobs.length, 0);
});
test("AI skill analysis excludes unsupported skills without blocking grounded role discovery", async () => {
  const before = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL };
  process.env.OPENAI_API_KEY = "synthetic";
  process.env.OPENAI_MODEL = "synthetic";
  try {
    const fetcher = async () => ({
      ok: true,
      json: async () => ({
        status: "completed",
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  roles: ["Java Developer"],
                  evidenceLineIds: [0],
                  skills: ["Kubernetes"],
                }),
              },
            ],
          },
        ],
      }),
    });
    const value = await analyzeResume(run, fetcher);
    assert.deepEqual(value.skills, []);
    assert.deepEqual(value.evidence, ["Built services using Java, SQL and React."]);
  } finally {
    for (const [k, v] of [
      ["OPENAI_API_KEY", before.key],
      ["OPENAI_MODEL", before.model],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

test("role evidence comes from original extracted lines including PDF line wrapping", async () => {
  const before = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL };
  process.env.OPENAI_API_KEY = "synthetic";
  process.env.OPENAI_MODEL = "synthetic";
  try {
    const input = {
      resumeText: "FULL STACK DEVELOPER\nReact.js and Node.js\nREST APIs with SQL",
      role: "Full Stack Developer",
    };
    const fetcher = async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(JSON.parse(body.input).resumeLines[1].text, "React.js and Node.js");
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [
            {
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    roles: ["Full Stack Developer"],
                    evidenceLineIds: [0, 1],
                    skills: ["React.js", "Node.js"],
                  }),
                },
              ],
            },
          ],
        }),
      };
    };
    const value = await analyzeResume(input, fetcher);
    assert.deepEqual(value.evidence, ["FULL STACK DEVELOPER", "React.js and Node.js"]);
    const invalid = async () => ({
      ok: true,
      json: async () => ({
        status: "completed",
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ roles: ["Developer"], evidenceLineIds: [999], skills: [] }),
              },
            ],
          },
        ],
      }),
    });
    await assert.rejects(
      () => analyzeResume(input, invalid),
      /could not select valid resume evidence/
    );
  } finally {
    for (const [k, v] of [
      ["OPENAI_API_KEY", before.key],
      ["OPENAI_MODEL", before.model],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

test("role evidence automatically retries invalid IDs and safely deduplicates valid IDs", async () => {
  const before = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL };
  process.env.OPENAI_API_KEY = "synthetic";
  process.env.OPENAI_MODEL = "synthetic";
  let calls = 0;
  try {
    const fetcher = async (_u, options) => {
      const body = JSON.parse(options.body);
      assert.deepEqual(body.text.format.schema.properties.evidenceLineIds.items.enum, [0]);
      calls++;
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [
            {
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    roles: ["Java Developer"],
                    evidenceLineIds: calls === 1 ? [999] : [0, 0],
                    skills: ["Java"],
                  }),
                },
              ],
            },
          ],
        }),
      };
    };
    const value = await analyzeResume(run, fetcher);
    assert.equal(calls, 2);
    assert.deepEqual(value.evidenceLineIds, [0]);
    assert.deepEqual(value.evidence, [run.resumeText]);
  } finally {
    for (const [k, v] of [
      ["OPENAI_API_KEY", before.key],
      ["OPENAI_MODEL", before.model],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

test("extra, blank, multiline and malformed skill suggestions do not block valid resume evidence", async () => {
  const before = { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL };
  process.env.OPENAI_API_KEY = "synthetic";
  process.env.OPENAI_MODEL = "synthetic";
  try {
    const input = { role: "Developer", resumeText: "React.js and Node.js. SQL databases." };
    const fetcher = async () => ({
      ok: true,
      json: async () => ({
        status: "completed",
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  roles: ["Developer"],
                  evidenceLineIds: [0],
                  skills: [
                    "React.js",
                    "Node.js",
                    "",
                    null,
                    "SQL\ndatabases",
                    "invented",
                    "contact@example.test",
                    ...Array(30).fill("React.js"),
                  ],
                }),
              },
            ],
          },
        ],
      }),
    });
    const value = await analyzeResume(input, fetcher);
    assert.deepEqual(value.skills, ["React.js", "Node.js", "SQL databases"]);
    assert.deepEqual(value.evidence, [input.resumeText]);
  } finally {
    for (const [k, v] of [
      ["OPENAI_API_KEY", before.key],
      ["OPENAI_MODEL", before.model],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});
