import { discoverSource } from "./discovery.mjs";
export function searchProfile(run) {
  const roles = [run.role, ...(run.analysis?.roles || [])].filter(
    (x) => typeof x === "string" && x.trim()
  );
  const seen = new Set();
  const queries = roles
    .map((x) => x.trim())
    .filter((x) => {
      const key = x.toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);
  const skills = (run.analysis?.skills || [])
    .filter(
      (x) =>
        typeof x === "string" && x.trim() && run.resumeText.toLowerCase().includes(x.toLowerCase())
    )
    .slice(0, 25);
  return { queries, skills };
}
export function jobSkillEvidence(job, profile) {
  const text = (job.title + " " + job.description).toLowerCase();
  const matchedSkills = profile.skills.filter((skill) => {
    const value = skill.toLowerCase();
    let start = 0;
    while ((start = text.indexOf(value, start)) !== -1) {
      const before = text[start - 1] || "",
        after = text[start + value.length] || "";
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
      start += value.length;
    }
    return false;
  });
  return {
    ...job,
    matchedSkills,
    skillCoverage: profile.skills.length
      ? Math.round((100 * matchedSkills.length) / profile.skills.length)
      : null,
  };
}
export async function discoverRelatedSource(
  browser,
  source,
  run,
  adapter = {},
  cancelled = () => false,
  direct = discoverSource
) {
  const profile = searchProfile(run),
    jobs = new Map(),
    passes = [];
  for (const role of profile.queries) {
    if (cancelled()) break;
    const result = await direct(browser, source, role, adapter, cancelled);
    passes.push({ role, ...result });
    for (const job of result.jobs) {
      const previous = jobs.get(job.id);
      jobs.set(
        job.id,
        jobSkillEvidence(
          { ...job, discoveryRoles: [...new Set([...(previous?.discoveryRoles || []), role])] },
          profile
        )
      );
    }
  }
  const values = [...jobs.values()].sort((a, b) => b.matchedSkills.length - a.matchedSkills.length);
  return {
    jobs: values,
    state:
      passes.length && passes.every((x) => x.state === "complete") ? "complete" : "needs_attention",
    method: "resume_roles",
    queries: passes.map((x) => x.role),
    checkedDetails: passes.reduce((n, x) => n + (x.checkedDetails || 0), 0),
    pagesChecked: passes.reduce((n, x) => n + (x.pagesChecked || 0), 0),
    pageLimitReached: passes.some((x) => x.pageLimitReached),
    message:
      `Retrieved ${values.length} unique descriptions using resume-supported searches: ${passes.map((x) => x.role).join("; ")}. ` +
      passes.map((x) => x.message).join(" "),
  };
}
