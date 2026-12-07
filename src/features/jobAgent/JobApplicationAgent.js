import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import {
  Bot,
  BriefcaseBusiness,
  CheckCheck,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe2,
  LoaderCircle,
  Play,
  RefreshCw,
  Search,
  Settings2,
  Upload,
  X,
  Trash2,
  LayoutGrid,
  List,
  MapPin,
  Sparkles,
  Check,
  ChevronLeft,
} from "lucide-react";
import { usePermissions } from "../../auth/PermissionContext";
import { SessionRetry } from "../../auth/SessionEntry";
import { parseFile } from "../resumeMatch/fileParser";
import {
  createJobAgentRun,
  deleteJobAgentRun,
  getJobAgentRun,
  jobAgentAction,
  jobAgentStatus,
  listJobAgentRuns,
} from "../../api/jobAgentApi";
import sources from "./sources.json";
import { defaultPreferences, matchJob, resumeProfile, safeJobUrl, stateLabel } from "./model";
import "./job-agent.css";
import JobAgentDemo from "./JobAgentDemo";
import { sampleResume } from "./demo";

const busyStates = ["queued", "analyzing", "searching", "preparing", "submitting"];
const message = (e) =>
  e?.response?.data?.message || e?.message || "The request could not be completed.";
const date = (value) => (value ? new Date(value).toLocaleString() : "Not yet");
function Download({ text, name }) {
  return (
    <button
      type="button"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      <FileText size={15} />
      Download resume text
    </button>
  );
}

export default function JobApplicationAgent() {
  const permissions = usePermissions();
  if (permissions.loading)
    return (
      <div className="ja-state" role="status">
        Verifying your access…
      </div>
    );
  if (!permissions.authenticated)
    return permissions.error === "unavailable" ? (
      <SessionRetry />
    ) : (
      <Navigate to="/login" replace />
    );
  if (!permissions.can("recruiting"))
    return (
      <div className="ja-state">
        <h1>Recruiting access required</h1>
        <p>Your administrator can grant access to the Recruiting resource.</p>
        <Link to="/dashboard/my-profile">Go to my profile</Link>
      </div>
    );
  return <AgentWorkspace canCreate={permissions.can("recruiting", "create")} />;
}
export function AgentWorkspace({ canCreate = true }) {
  const [demoMode, setDemoMode] = useState(false),
    [deleteTarget, setDeleteTarget] = useState(null),
    [sort, setSort] = useState("match"),
    [sourceFilter, setSourceFilter] = useState("all"),
    [layout, setLayout] = useState("grid");
  const [status, setStatus] = useState(null),
    [runs, setRuns] = useState([]),
    [run, setRun] = useState(null),
    [tab, setTab] = useState("jobs"),
    [setup, setSetup] = useState(true),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [candidate, setCandidate] = useState({ name: "", email: "", phone: "", reference: "" }),
    [resume, setResume] = useState(""),
    [filename, setFilename] = useState(""),
    [role, setRole] = useState(""),
    [preferences, setPreferences] = useState(defaultPreferences),
    [selectedSources, setSelectedSources] = useState(sources.map((x) => x.id)),
    [authorized, setAuthorized] = useState(false),
    [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(3);
  const active = useRef(true),
    version = useRef(0),
    fileVersion = useRef(0),
    selectedId = useRef(null),
    actionLock = useRef(false);
  const invalidate = useCallback(() => {
    version.current++;
    fileVersion.current++;
  }, []);
  const initialize = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, r] = await Promise.all([jobAgentStatus(), listJobAgentRuns()]);
      if (!active.current) return;
      setStatus(s);
      setRuns(r);
      if (r.length && !selectedId.current) {
        const current = await getJobAgentRun(r[0].id);
        if (!active.current || selectedId.current) return;
        selectedId.current = current.id;
        setRun(current);
        setSetup(false);
      }
    } catch (e) {
      if (active.current) setError(message(e));
    } finally {
      if (active.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    active.current = true;
    initialize();
    return () => {
      active.current = false;
      invalidate();
    };
  }, [initialize, invalidate]);
  useEffect(() => {
    if (!run?.id) return;
    const controller = new AbortController(),
      id = run.id,
      stamp = ++version.current;
    let pending = false;
    const poll = async () => {
      if (pending || document.visibilityState === "hidden" || actionLock.current) return;
      pending = true;
      try {
        const value = await getJobAgentRun(id, controller.signal);
        if (
          active.current &&
          version.current === stamp &&
          selectedId.current === id &&
          !actionLock.current
        ) {
          setRun(value);
          setRuns((rows) =>
            rows.map((row) =>
              row.id === id ? { ...row, state: value.state, updatedAt: value.updatedAt } : row
            )
          );
        }
      } catch (e) {
        if (!controller.signal.aborted && active.current) setError(message(e));
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(poll, 5000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [run?.id]);
  async function chooseRun(id) {
    if (actionLock.current) return;
    setSourceFilter("all");
    selectedId.current = id;
    const stamp = ++version.current;
    setBusy("load");
    setError("");
    setSelected(null);
    try {
      const value = await getJobAgentRun(id);
      if (active.current && stamp === version.current) {
        setRun(value);
        setSetup(false);
      }
    } catch (e) {
      if (active.current) setError(message(e));
    } finally {
      if (active.current) setBusy("");
    }
  }
  async function upload(file) {
    if (!file) return;
    const stamp = ++fileVersion.current;
    setBusy("parse");
    setError("");
    try {
      const text = await parseFile(file);
      if (!active.current || stamp !== fileVersion.current) return;
      const profile = resumeProfile(text, file.name);
      setResume(text);
      setFilename(file.name);
      setCandidate((old) => ({
        ...old,
        name: profile.name || old.name,
        email: (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [""])[0] || old.email,
      }));
      setRole(profile.title);
      setNotice("Resume read. Verify the candidate details and choose preferences.");
    } catch (e) {
      if (active.current && stamp === fileVersion.current) setError(message(e));
    } finally {
      if (active.current && stamp === fileVersion.current) setBusy("");
    }
  }
  async function start(event) {
    event.preventDefault();
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy("create");
    setError("");
    setSourceFilter("all");
    try {
      const value = await createJobAgentRun({
        candidate,
        resumeText: resume,
        filename,
        role,
        preferences,
        sourceIds: selectedSources,
        authorized,
      });
      if (!active.current) return;
      selectedId.current = value.id;
      setRun(value);
      setRuns((old) => [
        {
          id: value.id,
          candidateName: candidate.name,
          state: value.state,
          updatedAt: value.updatedAt,
        },
        ...old,
      ]);
      setSetup(false);
      setSelected(null);
      setResume("");
      setAuthorized(false);
      setNotice("Agent run started. Source results will appear as they are verified.");
    } catch (e) {
      if (active.current) setError(message(e));
    } finally {
      actionLock.current = false;
      if (active.current) setBusy("");
    }
  }
  async function action(actionName, jobId) {
    if (!run || actionLock.current) return;
    actionLock.current = true;
    setBusy(actionName + ":" + (jobId || ""));
    setError("");
    try {
      const value = await jobAgentAction(run.id, actionName, jobId ? { jobId } : {});
      if (active.current) {
        setRun(value);
        setNotice(
          actionName === "cancel"
            ? "Run cancelled."
            : actionName === "prepare"
              ? "Resume preparation queued."
              : "Application queued. Confirmation will appear only after the website acknowledges submission."
        );
      }
    } catch (e) {
      if (active.current) setError(message(e));
    } finally {
      actionLock.current = false;
      if (active.current) setBusy("");
    }
  }
  async function removeRun() {
    if (!deleteTarget || actionLock.current) return;
    const id = deleteTarget.id;
    actionLock.current = true;
    setBusy("delete");
    setError("");
    try {
      await deleteJobAgentRun(id);
      if (!active.current) return;
      setRuns((rows) => rows.filter((x) => x.id !== id));
      if (selectedId.current === id) {
        version.current++;
        selectedId.current = null;
        setRun(null);
        setSelected(null);
        setSetup(!runs.some((item) => item.id !== id));
      }
      setDeleteTarget(null);
      setNotice("Run removed from your workspace.");
    } catch (e) {
      if (active.current) setError(message(e));
    } finally {
      actionLock.current = false;
      if (active.current) setBusy("");
    }
  }
  const jobs = useMemo(
    () =>
      (run?.jobs || []).map((item) => ({
        ...item,
        score:
          run?.resumeText && item.description
            ? matchJob(run.resumeText, item.description).score
            : null,
      })),
    [run?.jobs, run?.resumeText]
  );
  const applications = run?.applications || [],
    sourceResults = run?.sourceResults || [],
    job = jobs.find((x) => x.id === selected),
    application = applications.find((x) => x.jobId === selected);
  const preparingResume = busy === "prepare:" + job?.id || application?.state === "preparing";
  const filtered = jobs
    .filter((x) => sourceFilter === "all" || x.sourceId === sourceFilter)
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "skills"
          ? (b.matchedSkills?.length || 0) - (a.matchedSkills?.length || 0)
          : (b.score ?? -1) - (a.score ?? -1)
    );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)),
    currentPage = Math.min(page, pageCount),
    visibleJobs = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    setPage(1);
  }, [sourceFilter, sort, pageSize, run?.id]);
  const updatePref = (key, value) => setPreferences((p) => ({ ...p, [key]: value }));
  if (demoMode) return <JobAgentDemo onClose={() => setDemoMode(false)} />;
  return (
    <main className={"job-agent " + (!setup && !loading ? "ja-studio" : "")}>
      <header className="ja-hero">
        <div className="ja-hero-copy">
          <span className="ja-eyebrow">
            <Bot size={15} />
            AI RECRUITING WORKSPACE
          </span>
          <h1>Find the right role. Faster.</h1>
          <p>
            Resume-led discovery across your hiring sources. Review, compare and prepare in one
            workspace.
          </p>
        </div>
        <div className="ja-hero-actions">
          <span className={"ja-connection " + (status?.workerReady ? "connected" : "")}>
            <i />
            {status?.workerReady ? "Worker connected" : "Worker setup required"}
          </span>
          <button type="button" onClick={() => setDemoMode(true)}>
            Try demo
          </button>
          <button
            type="button"
            className="ja-primary"
            disabled={!!busy || !canCreate}
            onClick={() => {
              setSetup(true);
              setSelected(null);
              setNotice("");
            }}
          >
            <Upload size={16} />
            New candidate run
          </button>
        </div>
      </header>
      <div className="ja-metrics">
        {[
          [BriefcaseBusiness, jobs.length, "Jobs discovered"],
          [
            Globe2,
            sourceResults.length + "/" + (run?.sourceIds?.length || sources.length),
            "Sources checked",
          ],
          [FileText, applications.filter((x) => x.resumeText).length, "Resumes prepared"],
          [
            CheckCheck,
            applications.filter((x) => x.state === "submitted").length,
            "Confirmed submissions",
          ],
        ].map(([Icon, n, label]) => (
          <div key={label}>
            <Icon size={19} />
            <strong>{n}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {error && (
        <div className="ja-alert" role="alert">
          {error}
          <button type="button" onClick={initialize} disabled={loading}>
            <RefreshCw size={14} />
            Retry connection
          </button>
        </div>
      )}
      {run?.jobLimitReached && !setup && (
        <p className="ja-notice">
          The result limit was reached. All selected portals are still checked. Narrow the role or
          select fewer portals in a new run for more results.
        </p>
      )}
      {notice && (
        <p className="ja-notice" role="status">
          {notice}
        </p>
      )}
      {run?.error && !setup && (
        <p className="ja-alert" role="alert">
          {run.error}
        </p>
      )}
      {status?.workerReady && !status?.aiReady && (
        <p className="ja-alert">
          The worker is connected. Configure its OpenAI key and model to enable analysis and
          automation.
        </p>
      )}
      {loading ? (
        <div className="ja-state" role="status">
          <LoaderCircle className="ja-spin" />
          Connecting to your workspace…
        </div>
      ) : setup ? (
        <form className="ja-setup" onSubmit={start}>
          <section className="ja-panel">
            <h2>
              <span>01</span>Candidate & resume
            </h2>
            <p>
              Resume text is sent to your private worker and OpenAI when you start. Confirm that you
              may process and submit this candidate’s information.
            </p>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                setResume(sampleResume);
                setFilename("demo-business-analyst-resume.txt");
                setCandidate({
                  name: "Alex Morgan",
                  email: "alex.morgan@example.test",
                  phone: "+1 202 555 0147",
                  reference: "FICTIONAL-DEMO",
                });
                setRole("Business Analyst");
                setSelectedSources(sources.map((x) => x.id));
                setPreferences({ ...defaultPreferences, mode: "prepare" });
                setAuthorized(false);
                setNotice(
                  "Sample resume loaded with all 26 portals selected. This is a fictional candidate. Keep search-and-prepare mode; do not submit applications."
                );
              }}
            >
              Load sample resume for a search-only run
            </button>
            <label className="ja-upload">
              <Upload />
              <strong>{filename || "Upload a candidate resume"}</strong>
              <span>PDF, DOCX or TXT · up to 10 MB</span>
              <input
                aria-label="Upload candidate resume"
                type="file"
                accept=".pdf,.docx,.txt"
                disabled={!!busy}
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <div className="ja-fields">
              {[
                ["name", "Candidate name"],
                ["email", "Candidate email"],
                ["phone", "Phone"],
                ["reference", "Candidate reference / record ID"],
              ].map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    required={key === "name" || key === "email"}
                    type={key === "email" ? "email" : "text"}
                    maxLength={key === "reference" ? 100 : 200}
                    value={candidate[key]}
                    onChange={(e) => setCandidate((c) => ({ ...c, [key]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <label>
              Target role{" "}
              <small>AI uses resume skills to search this role and a related role.</small>
              <input
                value={role}
                maxLength={160}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Senior Java Developer"
              />
            </label>
            <details>
              <summary>
                Review extracted resume text ({resume.length.toLocaleString()} characters)
              </summary>
              <textarea
                aria-label="Extracted resume text"
                value={resume}
                onChange={(e) => setResume(e.target.value)}
                rows={9}
                maxLength={100000}
              />
            </details>
          </section>
          <section className="ja-panel">
            <h2>
              <span>02</span>Search preferences
            </h2>
            <p className="ja-help">
              Search includes matching jobs still listed on the selected portals, regardless of
              posting date. Closed or expired listings are excluded. Check Source activity for
              blocked pages and search limits.
            </p>
            <div className="ja-fields">
              <label>
                Locations
                <input
                  value={preferences.location}
                  maxLength={200}
                  onChange={(e) => updatePref("location", e.target.value)}
                  placeholder="Any location, or city / state / country"
                />
              </label>
              <label>
                Work arrangement
                <select
                  value={preferences.arrangement}
                  onChange={(e) => updatePref("arrangement", e.target.value)}
                >
                  <option value="any">Any arrangement</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
              </label>
              <label>
                Employment type
                <select
                  value={preferences.employment}
                  onChange={(e) => updatePref("employment", e.target.value)}
                >
                  <option value="any">Any type</option>
                  <option value="fulltime">Full-time</option>
                  <option value="parttime">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="temporary">Temporary</option>
                  <option value="internship">Internship</option>
                </select>
              </label>
              <label>
                Sponsorship
                <select
                  value={preferences.sponsorship}
                  onChange={(e) => updatePref("sponsorship", e.target.value)}
                >
                  <option value="unspecified">Not specified — do not answer for candidate</option>
                  <option value="required">Required</option>
                  <option value="not_required">Not required</option>
                </select>
              </label>
            </div>
            <label>
              Work authorization{" "}
              <input
                value={preferences.authorization}
                maxLength={200}
                onChange={(e) => updatePref("authorization", e.target.value)}
                placeholder="Candidate’s verified work authorization, if provided"
              />
            </label>
            <label>
              Minimum keyword match: {preferences.minimumScore}%
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={preferences.minimumScore}
                onChange={(e) => updatePref("minimumScore", Number(e.target.value))}
              />
            </label>
            <label>
              Automation mode
              <select value={preferences.mode} onChange={(e) => updatePref("mode", e.target.value)}>
                <option value="prepare">Search and prepare — submit selected jobs</option>
                <option value="auto">Search, prepare and submit eligible jobs automatically</option>
              </select>
            </label>
            <p className="ja-help">
              Unknown preferences are held for attention before submission. Login, CAPTCHA and
              unmapped application questions require attention. Only verified site adapters can
              submit.
            </p>
          </section>
          <section className="ja-panel ja-full">
            <h2>
              <span>03</span>Job sources <small>{selectedSources.length} selected</small>
            </h2>
            <div className="ja-source-tools">
              <button type="button" onClick={() => setSelectedSources(sources.map((x) => x.id))}>
                Select all
              </button>
              <button type="button" onClick={() => setSelectedSources([])}>
                Clear
              </button>
            </div>
            <div className="ja-source-options">
              {sources.map((source) => (
                <label key={source.id}>
                  <input
                    type="checkbox"
                    checked={selectedSources.includes(source.id)}
                    onChange={(e) =>
                      setSelectedSources((ids) =>
                        e.target.checked
                          ? [...ids, source.id]
                          : ids.filter((id) => id !== source.id)
                      )
                    }
                  />
                  {source.name}
                </label>
              ))}
            </div>
          </section>
          <footer className="ja-setup-footer">
            <label>
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                required
              />
              I have this candidate’s authorization to process their resume and submit job
              applications using these preferences.
            </label>
            <button
              className="ja-primary"
              type="submit"
              disabled={
                !!busy ||
                !canCreate ||
                !resume.trim() ||
                !authorized ||
                !selectedSources.length ||
                !status?.workerReady ||
                !status?.aiReady
              }
            >
              {busy ? <LoaderCircle className="ja-spin" size={17} /> : <Play size={17} />}Start
              agent
            </button>
          </footer>
        </form>
      ) : (
        <div className="ja-workspace">
          <aside className="ja-sidebar">
            <h2>Workspace</h2>
            {[
              ["jobs", BriefcaseBusiness, "Discovered jobs"],
              ["applications", FileText, "Applications"],
              ["sources", Globe2, "Source activity"],
            ].map(([key, Icon, label]) => (
              <button
                type="button"
                key={key}
                className={tab === key ? "active" : ""}
                onClick={() => {
                  setTab(key);
                  setSelected(null);
                }}
              >
                <Icon size={17} />
                {label}
                <ChevronRight size={14} />
              </button>
            ))}
            <div className="ja-run-heading">
              <h3>Recent runs</h3>
              <button type="button" aria-label="Refresh runs" onClick={initialize}>
                <RefreshCw size={14} />
              </button>
            </div>
            {runs.map((item) => (
              <div className="ja-run-row" key={item.id}>
                <button
                  type="button"
                  className={"ja-run " + (item.id === run?.id ? "active" : "")}
                  disabled={!!busy}
                  onClick={() => chooseRun(item.id)}
                >
                  <strong>{item.candidateName || "Candidate"}</strong>
                  <small>
                    <i
                      className={"ja-run-dot " + (busyStates.includes(item.state) ? "running" : "")}
                    />
                    {stateLabel(item.state)}
                  </small>
                  <time>{date(item.updatedAt)}</time>
                </button>
                <button
                  type="button"
                  className="ja-run-remove"
                  aria-label={"Remove run for " + (item.candidateName || "Candidate")}
                  title={
                    busyStates.includes(item.state)
                      ? "Stop this run before removing it"
                      : "Remove run"
                  }
                  disabled={!!busy || !canCreate || busyStates.includes(item.state)}
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {!runs.length && <p className="ja-help">Your searches will appear here.</p>}
          </aside>
          <section className="ja-feed" aria-label="Discovered opportunities">
            {tab !== "jobs" && run?.searchProfile && (
              <details className="ja-search-context">
                <summary>
                  <Sparkles size={13} />
                  Search strategy: {run.searchProfile.queries.join(" / ")}
                  <span>{run.searchProfile.skills.length} resume skills</span>
                </summary>
                <div className="ja-skill-tags">
                  {run.searchProfile.skills.map((skill) => (
                    <span key={skill}>{skill}</span>
                  ))}
                </div>
              </details>
            )}
            {tab !== "jobs" && (
              <div className="ja-feed-heading">
                <div>
                  <span className="ja-eyebrow">{run?.candidate?.name || "CANDIDATE"}</span>
                  <h2>
                    {tab === "jobs"
                      ? "Your next opportunities"
                      : tab === "applications"
                        ? "Application tracker"
                        : "Source activity"}
                  </h2>
                  <p>
                    {run?.role || "Role analysis pending"} · {stateLabel(run?.state)}
                  </p>
                </div>
                {busyStates.includes(run?.state) && (
                  <button type="button" disabled={!!busy} onClick={() => action("cancel")}>
                    <X size={15} />
                    Stop run
                  </button>
                )}
              </div>
            )}
            {busyStates.includes(run?.state) && <SearchProgress run={run} jobs={jobs.length} />}
            {tab === "jobs" && (
              <>
                <div className="ja-results-toolbar">
                  <span>
                    <strong>{filtered.length}</strong>{" "}
                    {filtered.length === 1 ? "opportunity" : "opportunities"}
                    {busyStates.includes(run?.state) ? " - updating live" : ""}
                  </span>
                  <div>
                    <select
                      aria-label="Filter by portal"
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value)}
                    >
                      <option value="all">All portals</option>
                      {[...new Set(jobs.map((x) => x.sourceId).filter(Boolean))].map((id) => (
                        <option key={id} value={id}>
                          {sources.find((x) => x.id === id)?.name || id}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Sort jobs"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="match">Best keyword match</option>
                      <option value="skills">Most matched skills</option>
                      <option value="title">Job title A-Z</option>
                    </select>
                    {busyStates.includes(run?.state) && (
                      <button type="button" disabled={!!busy} onClick={() => action("cancel")}>
                        <X size={14} />
                        Stop run
                      </button>
                    )}
                    <div className="ja-view-switch">
                      <button
                        type="button"
                        aria-label="Grid view"
                        aria-pressed={layout === "grid"}
                        onClick={() => setLayout("grid")}
                      >
                        <LayoutGrid size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label="List view"
                        aria-pressed={layout === "list"}
                        onClick={() => setLayout("list")}
                      >
                        <List size={16} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="ja-results-viewport" key={currentPage + "-" + layout}>
                  <div className={"ja-job-grid " + (layout === "list" ? "ja-list-view" : "")}>
                    {visibleJobs.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={"ja-job " + (selected === item.id ? "selected" : "")}
                        onClick={() => setSelected(item.id)}
                      >
                        <div className="ja-job-top">
                          <span className="ja-company-icon">
                            {(item.company || item.sourceName || "J").slice(0, 2).toUpperCase()}
                          </span>
                          <span className="ja-match">{item.score ?? "—"}% match</span>
                        </div>
                        <small>{item.company || item.sourceName}</small>
                        <h3>{item.title}</h3>
                        <p className="ja-job-location">
                          <MapPin size={14} />
                          {item.location || "Location not specified"}
                        </p>
                        <div className="ja-skill-tags">
                          {(item.matchedSkills || []).slice(0, 4).map((skill) => (
                            <span key={skill}>{skill}</span>
                          ))}
                          {item.matchedSkills?.length > 4 && (
                            <span>+{item.matchedSkills.length - 4}</span>
                          )}
                        </div>
                        <footer>
                          <span>{item.sourceName}</span>
                          <span className="ja-view-job">
                            View job <ChevronRight size={15} />
                          </span>
                        </footer>
                      </button>
                    ))}
                  </div>
                  {!filtered.length && busyStates.includes(run?.state) && (
                    <div className="ja-skeleton-grid" aria-hidden="true">
                      {[1, 2, 3].map((n) => (
                        <div key={n}>
                          <i />
                          <span />
                          <span />
                          <span />
                        </div>
                      ))}
                    </div>
                  )}
                  {!filtered.length && !busyStates.includes(run?.state) && (
                    <div className="ja-empty">
                      <Search />
                      <h3>
                        {busyStates.includes(run?.state)
                          ? "Your agent is checking the sources"
                          : "No matching jobs yet"}
                      </h3>
                      <p>
                        {busyStates.includes(run?.state)
                          ? "Verified results appear here as each source finishes."
                          : "Check source activity for unavailable listings or adjust preferences in a new run."}
                      </p>
                    </div>
                  )}
                </div>
                <nav className="ja-pagination" aria-label="Job result pages">
                  <span>
                    {filtered.length
                      ? (currentPage - 1) * pageSize +
                        1 +
                        "-" +
                        Math.min(currentPage * pageSize, filtered.length)
                      : "0"}{" "}
                    of {filtered.length} jobs
                  </span>
                  <div>
                    <label>
                      Per page
                      <select
                        aria-label="Jobs per page"
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                      >
                        {[3, 6, 12, 24].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      aria-label="Previous results page"
                      disabled={currentPage === 1}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    {Array.from(
                      { length: Math.min(5, pageCount) },
                      (_, i) => Math.max(1, Math.min(currentPage - 2, pageCount - 4)) + i
                    ).map((n) => (
                      <button
                        type="button"
                        key={n}
                        aria-label={"Results page " + n}
                        aria-current={n === currentPage ? "page" : undefined}
                        onClick={() => setPage(n)}
                      >
                        {n}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="Next results page"
                      disabled={currentPage === pageCount}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </nav>
              </>
            )}
            {tab === "sources" && (
              <div className="ja-source-feed">
                {(run?.sourceIds || []).map((id) => {
                  const source = sources.find((s) => s.id === id),
                    result = sourceResults.find((s) => s.sourceId === id);
                  return (
                    <article key={id}>
                      <Globe2 size={19} />
                      <div>
                        <h3>{source?.name}</h3>
                        <p>
                          {result?.message ||
                            (run?.activeSourceIds?.includes(id)
                              ? "Searching this portal and reading matching job descriptions?"
                              : "Waiting for the agent to check this source.")}
                        </p>
                        {source?.note && <small>{source.note}</small>}
                      </div>
                      <span className="ja-badge">
                        {stateLabel(
                          result?.state ||
                            (run?.activeSourceIds?.includes(id) ? "searching" : "queued")
                        )}
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
            {tab === "applications" && (
              <div className="ja-source-feed">
                {applications.map((item) => {
                  const target = jobs.find((j) => j.id === item.jobId);
                  return (
                    <button type="button" key={item.jobId} onClick={() => setSelected(item.jobId)}>
                      <FileText size={19} />
                      <div>
                        <h3>{target?.title || "Job application"}</h3>
                        <p>{item.message || stateLabel(item.state)}</p>
                        <small>{date(item.updatedAt)}</small>
                      </div>
                      <span className="ja-badge">{stateLabel(item.state)}</span>
                    </button>
                  );
                })}
                {!applications.length && (
                  <div className="ja-empty">
                    <FileText />
                    <h3>Applications will appear here</h3>
                    <p>
                      Open a discovered job to prepare a resume, or use automatic mode on a new run.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
      {deleteTarget && (
        <RemoveRunDialog
          item={deleteTarget}
          busy={busy === "delete"}
          error={error}
          onCancel={() => setDeleteTarget(null)}
          onRemove={removeRun}
        />
      )}
      {job && (
        <JobDetailDialog onClose={() => setSelected(null)}>
          <section className="ja-detail" aria-label="Job details">
            <header>
              <div>
                <span className="ja-eyebrow">{job.company || job.sourceName}</span>
                <h2>{job.title}</h2>
                <p>
                  {job.location || "Location not specified"} · {job.score ?? "—"}% keyword match
                </p>
              </div>
              <button
                type="button"
                aria-label="Close job details"
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </header>
            <div className="ja-detail-grid">
              <article>
                <div className="ja-relevance">
                  <h3>
                    <Sparkles size={17} />
                    Why this job appears
                  </h3>
                  <p>
                    {job.discoveryRoles?.length
                      ? "Found through: " + job.discoveryRoles.join(", ")
                      : "Matched to your selected role."}
                  </p>
                  <p>
                    {job.matchedSkills?.length
                      ? "Skills also found in this description: " + job.matchedSkills.join(", ")
                      : "Review the description and keyword match for relevance."}
                  </p>
                </div>
                <div className="ja-description-heading">
                  <FileText size={19} />
                  <h3>Job description</h3>
                </div>
                <JobDescription text={job.description} />
                {safeJobUrl(job.url) && (
                  <a
                    className="ja-original-link"
                    href={safeJobUrl(job.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View original listing <ExternalLink size={14} />
                  </a>
                )}
              </article>
              <aside>
                <h3>
                  <Settings2 size={17} />
                  Application progress
                </h3>
                <p>{stateLabel(application?.state || "not_started")}</p>
                <p>{application?.message || "Prepare a role-focused resume to continue."}</p>
                {application?.receipt && (
                  <div className="ja-receipt">
                    <strong>Website confirmation</strong>
                    <p>{application.receipt.text}</p>
                    <small>{date(application.receipt.confirmedAt)}</small>
                  </div>
                )}
                {job.description && run?.resumeText && (
                  <MatchSummary text={run.resumeText} description={job.description} />
                )}
                <button
                  type="button"
                  disabled={
                    !!busy ||
                    !canCreate ||
                    !job.description ||
                    busyStates.includes(application?.state) ||
                    application?.state === "submitted"
                  }
                  className="ja-prepare-button"
                  aria-busy={preparingResume}
                  onClick={() => action("prepare", job.id)}
                >
                  {preparingResume ? (
                    <LoaderCircle className="ja-spin" size={18} />
                  ) : (
                    <FileText size={18} />
                  )}{" "}
                  {preparingResume ? "Preparing resume..." : "Prepare matching resume"}
                </button>
                {preparingResume && (
                  <div className="ja-resume-progress" role="status">
                    <span className="ja-resume-orbit">
                      <FileText size={24} />
                      <Sparkles size={14} />
                    </span>
                    <strong>Creating your tailored resume</strong>
                    <p>
                      The agent is comparing the job with the candidate's experience. This panel
                      updates automatically when the resume is ready.
                    </p>
                    <div className="ja-indeterminate">
                      <i />
                    </div>
                  </div>
                )}
                {application?.resumeText && !preparingResume && (
                  <>
                    <details>
                      <summary>Prepared resume</summary>
                      <p className="ja-jd">{application.resumeText}</p>
                    </details>
                    <Download text={application.resumeText} name="tailored-resume.txt" />
                    <button
                      className="ja-primary"
                      type="button"
                      disabled={
                        !!busy ||
                        !canCreate ||
                        !application.eligible ||
                        !job.submissionSupported ||
                        ["submitting", "submitted", "uncertain"].includes(application.state)
                      }
                      onClick={() => action("submit", job.id)}
                    >
                      <Play size={16} />
                      Submit through agent
                    </button>
                    {!job.submissionSupported && (
                      <p className="ja-help">
                        Submission adapter is not verified for this source. The agent will not claim
                        submission.
                      </p>
                    )}
                  </>
                )}
              </aside>
            </div>
          </section>
        </JobDetailDialog>
      )}
    </main>
  );
}

export function JobDescription({ text }) {
  if (!text)
    return (
      <p className="ja-help">
        This source has not provided a full job description. Resume preparation is available once
        the description is retrieved.
      </p>
    );
  const blocks = [];
  let list = null;
  const headings =
    /^(about (?:us|the (?:role|job|company|position))|job (?:description|summary|details)|(?:key |your |essential |primary )?responsibilities|(?:minimum |preferred |required )?(?:qualifications|requirements|skills)|what (?:you(?:'ll| will) do|we offer|you bring)|benefits|education|experience|compensation|salary|overview)$/i;
  text
    .replace(/\r/g, "")
    .split("\n")
    .forEach((raw) => {
      const line = raw.trim();
      if (!line) {
        list = null;
        return;
      }
      const bullet = line.match(/^(?:[-*\u2022]\s+|\d+[.)]\s+)(.+)$/);
      if (bullet) {
        if (!list) {
          list = [];
          blocks.push({ type: "list", items: list });
        }
        list.push(bullet[1]);
        return;
      }
      list = null;
      if ((line.endsWith(":") && line.length < 100) || headings.test(line.replace(/:$/, ""))) {
        blocks.push({ type: "heading", text: line.replace(/:$/, "") });
      } else blocks.push({ type: "paragraph", text: line });
    });
  return (
    <div className="ja-description-copy">
      {blocks.map((block, i) =>
        block.type === "list" ? (
          <ul key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ) : block.type === "heading" ? (
          <h4 key={i}>{block.text}</h4>
        ) : (
          <p key={i}>{block.text}</p>
        )
      )}
    </div>
  );
}

function MatchSummary({ text, description }) {
  const match = matchJob(text, description);
  return (
    <div className="ja-match-summary">
      <h4>Resume Match</h4>
      <p>
        <strong>{match.score}%</strong> weighted keyword match
      </p>
      <p>
        Matched:{" "}
        {match.matchedKeywords.map((x) => x.keyword).join(", ") || "No catalogue skills found"}
      </p>
      <p>Missing: {match.missingKeywords.map((x) => x.keyword).join(", ") || "None detected"}</p>
      <small>Keyword similarity is not a hiring decision.</small>
    </div>
  );
}

function SearchProgress({ run, jobs }) {
  const total = run.sourceIds?.length || 0,
    done = run.sourceResults?.length || 0,
    percent = total ? Math.min(100, Math.round((100 * done) / total)) : 0;
  const stage =
    run.state === "queued" ? 0 : run.state === "analyzing" ? 0 : run.state === "searching" ? 1 : 2;
  const steps = ["Understand resume", "Search portals", "Prepare matches"];
  const names = (run.activeSourceIds || []).map(
    (id) => sources.find((x) => x.id === id)?.name || id
  );
  return (
    <section className="ja-search-progress" aria-label="Search progress">
      <div className="ja-progress-top">
        <div className="ja-agent-orbit">
          <Sparkles size={24} />
        </div>
        <div>
          <span className="ja-eyebrow">YOUR AGENT IS WORKING</span>
          <h3>
            {run.state === "queued"
              ? "Your search is queued"
              : run.state === "analyzing"
                ? "Understanding your experience"
                : run.state === "searching"
                  ? "Finding your next opportunity"
                  : "Preparing your strongest matches"}
          </h3>
          <p role="status">
            {names.length
              ? "Reading " + names.join(" and ")
              : run.state === "queued"
                ? "Waiting for the worker. Your search will start automatically."
                : run.state === "analyzing"
                  ? "Identifying resume-supported skills and related roles."
                  : run.state === "searching"
                    ? "Checking original job descriptions. Results appear as portals finish."
                    : "Comparing jobs with your resume and preferences."}
          </p>
        </div>
        <span className="ja-live-pill">
          <i />
          Live updates
        </span>
      </div>
      <ol className="ja-search-steps">
        {steps.map((label, i) => (
          <li key={label} className={i < stage ? "done" : i === stage ? "current" : ""}>
            <span>{i < stage ? <Check size={14} /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="ja-progress-label">
        <span>
          {done} of {total} portals checked
        </span>
        <strong>
          {jobs} {jobs === 1 ? "job" : "jobs"} discovered
        </strong>
      </div>
      <div
        className="ja-real-progress"
        role="progressbar"
        aria-label="Portals checked"
        aria-valuemin={0}
        aria-valuemax={total || 1}
        aria-valuenow={done}
      >
        <span style={{ width: percent + "%" }} />
      </div>
      <small>You can explore retrieved jobs while the remaining portals are checked.</small>
    </section>
  );
}
function RemoveRunDialog({ item, busy, error, onCancel, onRemove }) {
  const cancel = useRef(null),
    confirm = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    cancel.current?.focus();
    return () => previous?.focus?.();
  }, []);
  return (
    <div className="ja-dialog-backdrop">
      <section
        className="ja-remove-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ja-remove-title"
        aria-describedby="ja-remove-description"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) onCancel();
          if (e.key === "Tab") {
            e.preventDefault();
            (document.activeElement === cancel.current ? confirm : cancel).current?.focus();
          }
        }}
      >
        <span className="ja-delete-icon">
          <Trash2 size={24} />
        </span>
        <h2 id="ja-remove-title">Remove this run?</h2>
        <p id="ja-remove-description">
          Remove the saved search, discovered jobs and prepared resumes for{" "}
          {item.candidateName || "this candidate"} from your workspace. This cannot be undone. It
          does not withdraw submitted applications; duplicate-submission protection is retained.
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button ref={cancel} type="button" disabled={busy} onClick={onCancel}>
            Keep run
          </button>
          <button
            ref={confirm}
            type="button"
            className="ja-danger"
            disabled={busy}
            onClick={onRemove}
          >
            {busy ? <LoaderCircle className="ja-spin" size={16} /> : <Trash2 size={16} />}Remove run
          </button>
        </footer>
      </section>
    </div>
  );
}

function JobDetailDialog({ children, onClose }) {
  const panel = useRef(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement,
      overflow = document.body.style.overflow,
      content = document.querySelector(".ai-tools-content"),
      contentOverflow = content?.style.overflow;
    document.body.style.overflow = "hidden";
    if (content) content.style.overflow = "hidden";
    const root = panel.current;
    root?.querySelector('button[aria-label="Close job details"]')?.focus();
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const controls = [
          ...root.querySelectorAll(
            'button:not(:disabled),a[href],input,select,textarea,summary,[tabindex="0"]'
          ),
        ].filter((x) => x.getClientRects().length);
        if (!controls.length) {
          e.preventDefault();
          root.focus();
          return;
        }
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      if (content) content.style.overflow = contentOverflow;
      document.removeEventListener("keydown", key);
      previous?.focus?.();
    };
  }, []);
  return (
    <div
      className="ja-job-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ja-job-dialog"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Job opportunity details"
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
