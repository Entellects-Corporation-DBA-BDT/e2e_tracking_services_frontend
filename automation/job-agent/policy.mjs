import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
export class UserError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
export const plain = (value, max = 200) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
export const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
export function allowedUrl(value, source) {
  try {
    const u = new URL(value);
    if (
      u.protocol !== "https:" ||
      (u.port && u.port !== "443") ||
      u.username ||
      u.password ||
      !source.hosts.includes(u.hostname.toLowerCase())
    )
      return null;
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}
export function publicAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (net.isIPv6(address)) {
    const a = address.toLowerCase();
    if (a.startsWith("::ffff:")) return publicAddress(a.slice(7));
    return !["::", "::1"].includes(a) && !/^f[cd]|^fe[89ab]|^ff/.test(a);
  }
  return false;
}
export async function publicHttps(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443"))
      return false;
    const addresses = await dns.lookup(u.hostname, { all: true });
    return addresses.length > 0 && addresses.every((x) => publicAddress(x.address));
  } catch {
    return false;
  }
}
export function validateRun(body, sources) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new UserError("A candidate and resume are required.");
  if (body.authorized !== true) throw new UserError("Candidate authorization is required.");
  const text = plain(body.resumeText, 100001);
  if (text.length < 50 || text.length > 100000)
    throw new UserError("Resume text must contain 50–100,000 characters.");
  const c = body.candidate || {},
    candidate = {
      name: plain(c.name),
      email: plain(c.email).toLowerCase(),
      phone: plain(c.phone),
      reference: plain(c.reference, 100),
    };
  if (!candidate.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate.email))
    throw new UserError("Provide the candidate’s name and valid email.");
  const ids = Array.isArray(body.sourceIds) ? [...new Set(body.sourceIds)] : [];
  if (!ids.length || ids.some((id) => !sources.some((s) => s.id === id)))
    throw new UserError("Choose valid job sources.");
  const p = body.preferences || {},
    enums = {
      arrangement: ["any", "remote", "hybrid", "onsite"],
      employment: ["any", "fulltime", "parttime", "contract", "temporary", "internship"],
      sponsorship: ["unspecified", "required", "not_required"],
      mode: ["prepare", "auto"],
    };
  for (const [key, values] of Object.entries(enums))
    if (!values.includes(p[key])) throw new UserError("Choose a valid " + key + " preference.");
  const score = Number(p.minimumScore);
  if (!Number.isFinite(score) || score < 0 || score > 100)
    throw new UserError("Minimum match must be between 0 and 100.");
  const synthetic = /DEMONSTRATION RESUME\s*-\s*FICTIONAL CANDIDATE/i.test(text);
  return {
    candidate,
    resumeText: text,
    filename: plain(body.filename),
    role: plain(body.role, 160),
    sourceIds: ids,
    authorized: true,
    synthetic,
    preferences: {
      location: plain(p.location),
      authorization: plain(p.authorization),
      minimumScore: score,
      ...Object.fromEntries(Object.keys(enums).map((key) => [key, p[key]])),
      ...(synthetic ? { mode: "prepare" } : {}),
    },
  };
}
export function canonicalJob(value) {
  const u = new URL(value);
  for (const key of [...u.searchParams.keys()])
    if (/^(utm_|source$|ref$|tracking)/i.test(key)) u.searchParams.delete(key);
  u.hash = "";
  u.searchParams.sort();
  return u.href;
}
export const duplicateKey = (email, url) =>
  digest(email.trim().toLowerCase() + "\n" + canonicalJob(url));
export function validateSelection(ids, lines) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 12 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !Number.isInteger(id) || id < 0 || id >= lines.length)
  )
    throw new UserError("AI returned unsupported resume evidence. Please retry.");
  return ids.map((id) => lines[id]);
}
export function canSubmit(run, job, application, adapter) {
  return Boolean(
    !run.synthetic &&
      run.authorized &&
      run.preferences.authorization &&
      run.preferences.sponsorship !== "unspecified" &&
      job.description &&
      application?.resumeText &&
      application.eligible === true &&
      adapter?.enabled === true &&
      adapter?.verifiedAt &&
      adapter?.submitSelector &&
      adapter?.confirmationSelector &&
      adapter?.confirmationText &&
      adapter?.fields?.length
  );
}
