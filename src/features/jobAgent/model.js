import { candidateFromText } from "../resumeMatch/fileParser";
import { scoreCandidate } from "../resumeMatch/multiResumeAnalyzer";
export const defaultPreferences = {
  location: "",
  arrangement: "any",
  employment: "any",
  sponsorship: "unspecified",
  authorization: "",
  minimumScore: 60,
  mode: "prepare",
};
export function resumeProfile(text, filename) {
  return candidateFromText(text, filename);
}
export function matchJob(resumeText, description) {
  return scoreCandidate({ resumeText, skills: [], experience: 0 }, description);
}
export function safeJobUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
export const stateLabel = (value) =>
  ({
    complete: "Checked",
    not_started: "Not started",
    queued: "Queued",
    analyzing: "Reading resume",
    searching: "Searching sources",
    ready: "Search complete",
    partial: "Search needs attention",
    failed: "Failed",
    interrupted: "Interrupted",
    cancelled: "Cancelled",
    preparing: "Preparing resume",
    prepared: "Resume prepared",
    submitting: "Submitting",
    submitted: "Submission confirmed",
    needs_attention: "Needs attention",
    uncertain: "Submission unconfirmed",
    not_configured: "Setup required",
  })[value] ||
  value ||
  "Not started";
