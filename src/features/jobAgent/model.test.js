import { matchJob, resumeProfile, safeJobUrl } from "./model";
import sources from "./sources.json";
test("all 26 requested sources have unique identities and approved HTTPS entry points", () => {
  expect(sources).toHaveLength(26);
  expect(new Set(sources.map((s) => s.id)).size).toBe(26);
  sources.forEach((s) => {
    expect(new URL(s.url).protocol).toBe("https:");
    expect(s.hosts).toContain(new URL(s.url).hostname);
  });
});
test("reads resume role and reuses the existing Resume Match skill engine", () => {
  const text =
    "Synthetic Candidate\nSenior Java Developer\nJava Spring Boot SQL engineer with 5 years experience.";
  expect(resumeProfile(text, "resume.txt").title).toBe("Senior Java Developer");
  const match = matchJob(text, "Java Spring Boot SQL developer");
  expect(match.score).toBeGreaterThan(0);
  expect(match.matchedKeywords.some((x) => x.keyword.toLowerCase() === "java")).toBe(true);
});
test("job links cannot execute scripts, expose credentials or downgrade HTTPS", () => {
  expect(safeJobUrl("https://jobs.example.test/job/1")).toBe("https://jobs.example.test/job/1");
  for (const url of [
    "javascript:alert(1)",
    "http://jobs.example.test",
    "https://user:pass@example.test",
    "//example.test",
  ])
    expect(safeJobUrl(url)).toBeNull();
});
