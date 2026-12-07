import ProjectIdentity from "./ProjectIdentity";
import "./workplace.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  FaCheck,
  FaClock,
  FaCopy,
  FaDownload,
  FaEye,
  FaPaperPlane,
  FaPlus,
  FaSave,
  FaTimes,
  FaTrashAlt,
} from "react-icons/fa";
import { useTheme } from "../../auth/ThemeContext";
import { teamflowApi, teamflowMessage, saveTeamflowBlob } from "./api";
import { currentIsoWeek, exportTeamflowExcel, TEAMFLOW_CONFIG } from "./config";
import TeamflowModal from "./TeamflowModal";
import "./teamflow.css";
import "./weekly-timesheets.css";
import "./workplace.css";
const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const hours = (value) => Math.round((Number(value) || 0) * 100) / 100;
export function weekMonday(year, week) {
  const d = new Date(Date.UTC(year, 0, 4));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + (week - 1) * 7);
  return d;
}
const formatDate = (date) =>
  date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const rowTotal = (row) => hours(days.reduce((n, day) => n + hours(row[day + "_hours"]), 0));
export function safeTimesheetCsv(rows) {
  const columns = [
    ["user_name", "Candidate"],
    ["year", "Year"],
    ["week_no", "Week"],
    ["entry_type", "Type"],
    ["project_name", "Project"],
    ["task_name", "Task"],
    ["worked_on", "Description"],
    ...days.map((d) => [d + "_hours", d.toUpperCase()]),
    ["total_hours", "Total hours"],
    ["status", "Status"],
  ];
  const cell = (value) => {
    let s = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    "\ufeff" +
    [
      columns.map(([, label]) => cell(label)).join(","),
      ...rows.map((row) =>
        columns.map(([key]) => cell(key === "total_hours" ? rowTotal(row) : row[key])).join(",")
      ),
    ].join("\r\n")
  );
}
export default function WeeklyTimesheets({ candidateId }) {
  const location = useLocation(),
    theme = useTheme(),
    initial = useMemo(() => {
      const q = new URLSearchParams(location.search),
        fallback = currentIsoWeek();
      return {
        year: Number(q.get("year")) || fallback.year,
        week_no: Number(q.get("week_no")) || fallback.week_no,
      };
    }, [location.search]);
  const [week, setWeek] = useState(initial),
    [candidate, setCandidate] = useState(
      candidateId || new URLSearchParams(location.search).get("candidate_id") || ""
    ),
    [status, setStatus] = useState(""),
    [result, setResult] = useState(null),
    [entries, setEntries] = useState([]),
    [options, setOptions] = useState({ users: [], projects: [] }),
    [version, setVersion] = useState(0),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [editor, setEditor] = useState(null),
    [tasks, setTasks] = useState([]),
    [reason, setReason] = useState(""),
    [review, setReview] = useState(null),
    [reviewNote, setReviewNote] = useState(""),
    [archive, setArchive] = useState(null),
    [page, setPage] = useState(1),
    [limit, setLimit] = useState(5);
  useEffect(() => {
    setWeek(initial);
    setCandidate(candidateId || new URLSearchParams(location.search).get("candidate_id") || "");
  }, [initial, candidateId, location.search]);
  const queryKey = JSON.stringify({
    ...week,
    candidate_id: candidate || undefined,
    status: status || undefined,
  });
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([
      teamflowApi.weekly(JSON.parse(queryKey), controller.signal),
      teamflowApi.options("teamflow_timesheets", controller.signal),
    ])
      .then(([response, choices]) => {
        if (active) {
          setResult(response.data);
          setEntries(response.data.entries);
          setOptions(choices.data);
          setReason("");
          setPage(1);
        }
      })
      .catch((e) => {
        if (active && e.code !== "ERR_CANCELED") setError(teamflowMessage(e));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      controller.abort();
    };
  }, [queryKey, version]);
  const project = editor?.project_id;
  useEffect(() => {
    setTasks([]);
    if (!project || editor?.entry_type !== "project") return;
    let active = true;
    const controller = new AbortController();
    teamflowApi
      .tasks(project, controller.signal)
      .then((r) => active && setTasks(r.data))
      .catch((e) => {
        if (active && e.code !== "ERR_CANCELED") setError(teamflowMessage(e));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [project, editor?.entry_type]);
  const original = new Map((result?.entries || []).map((row) => [Number(row.id), row]));
  const changed = entries.filter((row) =>
      days.some(
        (day) =>
          hours(row[day + "_hours"]) !== hours(original.get(Number(row.id))?.[day + "_hours"])
      )
    ),
    dirty = changed.length > 0;
  const all = result?.scope === "ALL",
    reviewMode = all && !candidate,
    permissions = result?.permissions || {},
    selectedCandidate = result?.candidate_id;
  const autoChanged = changed.some((row) => row.source_type === "attendance");
  const refresh = useCallback(() => setVersion((n) => n + 1), []),
    payload = () => ({ ...week, candidate_id: selectedCandidate || candidate || undefined }),
    notice = () => window.dispatchEvent(new Event("e2e-notifications-changed"));
  useEffect(() => {
    if (dirty || editor || review || busy) return;
    const update = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = setInterval(update, 20000);
    return () => clearInterval(timer);
  }, [dirty, editor, review, busy, refresh]);
  const move = (next) => {
    if (dirty) {
      setError("Save your hour changes before changing the week or candidate.");
      return false;
    }
    next();
    setError("");
    setMessage("");
    return true;
  };
  const shift = (offset) => {
    const date = weekMonday(week.year, week.week_no);
    date.setUTCDate(date.getUTCDate() + offset * 7);
    move(() =>
      setWeek(
        currentIsoWeek(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
      )
    );
  };
  const downloadExcel = async () => {
    setBusy(true);
    setError("");
    try {
      await exportTeamflowExcel(TEAMFLOW_CONFIG.timesheets, entries);
      setMessage("Excel report downloaded.");
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const perform = async (action) => {
    setBusy(true);
    setError("");
    try {
      const r = await action();
      setMessage(r.message || "Timesheet updated.");
      setEditor(null);
      setReview(null);
      setArchive(null);
      refresh();
      notice();
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const save = (submit) => {
    if (autoChanged && !reason.trim()) {
      setError("Enter a reason for adjusting recorded work hours.");
      return;
    }
    perform(() =>
      teamflowApi.saveWeek({
        ...payload(),
        submit,
        entries: changed.map((row) => ({ ...row, adjustment_reason: reason })),
      })
    );
  };
  const add = (event) => {
    event.preventDefault();
    if (autoChanged && !reason.trim()) {
      setError("Add an adjustment reason before saving your changed work hours.");
      return;
    }
    perform(() =>
      teamflowApi.saveWeek({
        ...payload(),
        entries: [...changed.map((row) => ({ ...row, adjustment_reason: reason })), editor],
      })
    );
  };
  const start = weekMonday(week.year, week.week_no),
    end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const totals = days.map((day) =>
      hours(entries.reduce((n, row) => n + hours(row[day + "_hours"]), 0))
    ),
    total = hours(totals.reduce((n, value) => n + value, 0));
  const grouped = Object.values(
    entries.reduce((map, row) => {
      const key = row.user_id;
      if (!map[key])
        map[key] = { candidate_id: row.candidate_id, name: row.user_name, rows: [], total: 0 };
      map[key].rows.push(row);
      map[key].total += rowTotal(row);
      return map;
    }, {})
  );
  const pending = entries.filter((row) => row.status === "Pending");
  const openReview = (statusValue, group) => {
    setReview({
      status: statusValue,
      candidate_id: group.candidate_id,
      entry_ids: group.rows.filter((r) => r.status === "Pending").map((r) => r.id),
      name: group.name,
    });
    setReviewNote("");
    setError("");
  };
  const currentRows = grouped.slice((page - 1) * limit, page * limit),
    pages = Math.max(1, Math.ceil(grouped.length / limit));
  return (
    <main className={"teamflow-page tf-weekly" + (theme?.darkMode ? " tf-dark" : "")}>
      <header className="tf-week-hero">
        <div>
          <small>{reviewMode ? "TEAM TIMESHEETS" : "MY TIMESHEETS"}</small>
          <h1>{reviewMode ? "Weekly timesheet review" : "Weekly time entry"}</h1>
          <p>Record project work, leave, and training, then submit it for approval.</p>
        </div>
        <div>
          {!reviewMode && permissions.create && (
            <button
              type="button"
              disabled={busy || loading || dirty}
              onClick={() => perform(() => teamflowApi.copyWeek(payload()))}
              title="Copy previous week’s activities with zero hours"
            >
              <FaCopy />
              Copy previous
            </button>
          )}
          {permissions.export && (
            <>
              <button
                type="button"
                disabled={busy || loading}
                onClick={() =>
                  saveTeamflowBlob(
                    new Blob([safeTimesheetCsv(entries)], { type: "text/csv;charset=utf-8" }),
                    `timesheets-${week.year}-W${week.week_no}.csv`
                  )
                }
              >
                <FaDownload />
                Export CSV
              </button>
              <button type="button" disabled={busy || loading} onClick={downloadExcel}>
                Excel
              </button>
            </>
          )}
        </div>
      </header>
      <div className="tf-week-stats">
        {[
          ["Today", `${hours(result?.summary.today_hours)}h`, FaClock],
          ["This week", `${total}h`, FaClock],
          ["Pending", result?.summary.pending || 0, FaPaperPlane],
          ["Approved", result?.summary.approved || 0, FaCheck],
          ["Status", dirty ? "Draft" : result?.summary.status || "Draft", FaCheck],
        ].map(([label, value, Icon]) => (
          <article key={label}>
            <span>
              <Icon />
            </span>
            <div>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          </article>
        ))}
      </div>
      <section className="tf-week-toolbar">
        <div className="tf-week-pager">
          <button
            type="button"
            aria-label="Previous week"
            disabled={busy}
            onClick={() => shift(-1)}
          >
            ‹
          </button>
          <div>
            <strong>
              {formatDate(start)} – {formatDate(end)}
            </strong>
            <small>Week {week.week_no}</small>
          </div>
          <button type="button" aria-label="Next week" disabled={busy} onClick={() => shift(1)}>
            ›
          </button>
        </div>
        <div className="tf-week-filters">
          <label>
            Week
            <input
              aria-label="Timesheet week"
              type="week"
              value={`${week.year}-W${String(week.week_no).padStart(2, "0")}`}
              onChange={(e) => {
                const [year, no] = e.target.value.split("-W");
                if (year && no) move(() => setWeek({ year: Number(year), week_no: Number(no) }));
              }}
            />
          </label>
          {all && !candidateId && (
            <label>
              Candidate
              <select
                aria-label="Timesheet candidate"
                value={candidate}
                onChange={(e) => move(() => setCandidate(e.target.value))}
              >
                <option value="">All candidates</option>
                {options.users
                  .filter((u) => u.id)
                  .map((u) => (
                    <option key={u.user_id} value={u.id}>
                      {u.name || u.username}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Status
            <select
              aria-label="Timesheet status"
              value={status}
              onChange={(e) => move(() => setStatus(e.target.value))}
            >
              <option value="">All statuses</option>
              {["Draft", "Pending", "Approved", "Rejected"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {!reviewMode && permissions.create && (
            <button
              type="button"
              disabled={busy || loading}
              onClick={() => {
                setError("");
                setEditor({
                  entry_type: "project",
                  project_id: "",
                  task_issue_id: "",
                  task_name: "",
                  worked_on: "",
                  ...Object.fromEntries(days.map((day) => [day + "_hours", 0])),
                });
              }}
            >
              <FaPlus />
              Add work entry
            </button>
          )}
        </div>
      </section>
      {error && (
        <p role="alert" className="tf-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="tf-success">
          {message}
        </p>
      )}
      {loading && <p role="status">Loading weekly work…</p>}
      {reviewMode ? (
        <section className="tf-week-grid-card">
          <div className="tf-table-scroll">
            <table>
              <thead>
                <tr>
                  {["Candidate", "Week", "Entries", "Hours", "Status", "Submitted", "Actions"].map(
                    (label) => (
                      <th key={label}>{label}</th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {currentRows.length ? (
                  currentRows.map((group) => (
                    <tr key={group.candidate_id}>
                      <td>
                        <strong>{group.name}</strong>
                        <small>Candidate #{group.candidate_id}</small>
                      </td>
                      <td>
                        Week {week.week_no}, {week.year}
                      </td>
                      <td>{group.rows.length}</td>
                      <td>
                        <b>{hours(group.total)}h</b>
                      </td>
                      <td>
                        {[...new Set(group.rows.map((r) => r.status))].map((s) => (
                          <span key={s} className={"tf-status " + s.toLowerCase()}>
                            {s}
                          </span>
                        ))}
                      </td>
                      <td>
                        {group.rows
                          .map((r) => r.submitted_at || r.created_at || "")
                          .sort()
                          .at(-1) || "—"}
                      </td>
                      <td>
                        <div className="tf-week-review-actions">
                          <button
                            disabled={busy || loading}
                            aria-label={`View ${group.name} timesheet`}
                            title="View work details"
                            onClick={() => move(() => setCandidate(group.candidate_id))}
                          >
                            <FaEye />
                          </button>
                          {group.rows.some((r) => r.status === "Pending") && (
                            <>
                              {permissions.approve && (
                                <button
                                  className="approve"
                                  disabled={busy || loading}
                                  aria-label={`Approve ${group.name} timesheet`}
                                  onClick={() => openReview("Approved", group)}
                                >
                                  <FaCheck />
                                </button>
                              )}
                              {permissions.reject && (
                                <button
                                  className="reject"
                                  disabled={busy || loading}
                                  aria-label={`Reject ${group.name} timesheet`}
                                  onClick={() => openReview("Rejected", group)}
                                >
                                  <FaTimes />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>No timesheets match this week and filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className="tf-pagination">
            <label>
              Rows
              <select
                aria-label="Review rows"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 25].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <span>
              {grouped.length} candidates · Page {page} of {pages}
            </span>
            <div>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          </footer>
        </section>
      ) : (
        <>
          {entries.length ? (
            <section className="tf-week-grid-card">
              <div className="tf-table-scroll">
                <table className="tf-hours-table">
                  <thead>
                    <tr>
                      <th>Type, project & activity</th>
                      {days.map((day, index) => (
                        <th key={day}>
                          {day.toUpperCase()}
                          <small>{result?.week.days[index]?.date?.slice(-2)}</small>
                        </th>
                      ))}
                      <th>Total</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((row) => {
                      const editable =
                        permissions.edit && ["Draft", "Rejected"].includes(row.status);
                      return (
                        <tr key={row.id}>
                          <td>
                            <strong>
                              {row.project_name ? (
                                <ProjectIdentity
                                  project={
                                    options.projects.find(
                                      (p) => String(p.id) === String(row.project_id)
                                    ) || row
                                  }
                                  name={row.project_name}
                                  compact
                                />
                              ) : (
                                row.entry_type
                              )}
                            </strong>
                            <span>{row.task_name}</span>
                            <small>
                              {row.entry_type.toUpperCase()} ·{" "}
                              {row.source_type === "attendance"
                                ? "Daily work"
                                : row.worked_on || "Manual entry"}
                            </small>
                            <span className={"tf-status " + row.status.toLowerCase()}>
                              {row.status}
                            </span>
                            {row.worked_on && (
                              <details>
                                <summary>Work details</summary>
                                <p>{row.worked_on}</p>
                                {row.review_note && <p>Reviewer: {row.review_note}</p>}
                              </details>
                            )}
                          </td>
                          {days.map((day, index) => (
                            <td key={day}>
                              <input
                                aria-label={`${day.toUpperCase()} hours for ${row.task_name}`}
                                type="number"
                                min="0"
                                max={result?.week.days[index]?.max_hours || 24}
                                step="0.01"
                                disabled={!editable || busy || loading}
                                value={row[day + "_hours"] ?? 0}
                                onChange={(e) =>
                                  setEntries((current) =>
                                    current.map((r) =>
                                      r.id === row.id
                                        ? { ...r, [day + "_hours"]: e.target.value }
                                        : r
                                    )
                                  )
                                }
                              />
                            </td>
                          ))}
                          <td>
                            <b>{rowTotal(row)}h</b>
                          </td>
                          <td>
                            {editable && permissions.delete && (
                              <button
                                type="button"
                                className="tf-entry-remove"
                                aria-label={`Remove ${row.task_name}`}
                                disabled={busy || dirty || loading}
                                onClick={() => setArchive(row)}
                              >
                                <FaTrashAlt />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="tf-week-totals">
                      <th>Daily totals</th>
                      {totals.map((n, i) => (
                        <td key={i}>{n}h</td>
                      ))}
                      <td>{total}h</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            !loading &&
            !(result?.daily_work || []).length && (
              <section className="tf-week-empty">
                <FaClock />
                <h3>No time entries yet</h3>
                <p>Add a project, leave, or training entry to begin this week.</p>
              </section>
            )
          )}
          {autoChanged && (
            <label className="tf-hours-reason">
              Reason for adjusting recorded hours *
              <input
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why entered hours differ from the clocked work"
              />
            </label>
          )}
          <section className="tf-week-submit">
            <div>
              <strong>{total} hours</strong> ready for review
              {dirty && <small>Unsaved changes</small>}
            </div>
            <div>
              {dirty && (
                <button
                  type="button"
                  className="tf-secondary"
                  disabled={busy || loading}
                  onClick={() => save(false)}
                >
                  <FaSave />
                  Save hours
                </button>
              )}
              {permissions.edit &&
                entries.some((r) => ["Draft", "Rejected"].includes(r.status)) && (
                  <button
                    type="button"
                    disabled={busy || loading || total <= 0}
                    onClick={() => save(true)}
                  >
                    <FaPaperPlane />
                    Submit timesheet
                  </button>
                )}
              {pending.length > 0 && permissions.approve && (
                <button
                  className="tf-approve-button"
                  disabled={busy || dirty || loading}
                  onClick={() =>
                    openReview("Approved", {
                      candidate_id: selectedCandidate,
                      name: entries[0]?.user_name,
                      rows: pending,
                    })
                  }
                >
                  <FaCheck />
                  Approve pending
                </button>
              )}
              {pending.length > 0 && permissions.reject && (
                <button
                  className="tf-secondary"
                  disabled={busy || dirty || loading}
                  onClick={() =>
                    openReview("Rejected", {
                      candidate_id: selectedCandidate,
                      name: entries[0]?.user_name,
                      rows: pending,
                    })
                  }
                >
                  Reject pending
                </button>
              )}
            </div>
          </section>
          <section className="tf-week-worklogs">
            <header>
              <div>
                <h2>Daily work progress</h2>
                <p>Your work plans, completed tasks and recorded hours for this week.</p>
              </div>
              {permissions.create &&
                (result?.daily_work || []).some(
                  (r) => r.logout_time && !Number(r.linked_entries)
                ) && (
                  <button
                    type="button"
                    disabled={busy || dirty}
                    onClick={() => perform(() => teamflowApi.importWeek(payload()))}
                  >
                    Use recorded work hours
                  </button>
                )}
            </header>
            {(result?.daily_work || []).length ? (
              result.daily_work.map((log) => (
                <article key={log.id}>
                  <div>
                    <strong>{log.login_time?.slice(0, 10)}</strong>
                    <span>
                      <ProjectIdentity
                        project={
                          options.projects.find((p) => String(p.id) === String(log.project_id)) ||
                          log
                        }
                        name={log.project_name}
                        compact
                      />{" "}
                      · {log.module_name}
                    </span>
                    <small>
                      {log.logout_time
                        ? `${hours(Object.values(log.daily_hours || {}).reduce((n, h) => n + Number(h), 0))}h recorded`
                        : log.clock_source === "profile"
                          ? "Working · hours finalize at clock out"
                          : "Legacy entry · logout needs review"}
                    </small>
                  </div>
                  <div>
                    <p>
                      <b>Planned:</b> {log.working_on || "—"}
                    </p>
                    <p>
                      <b>Completed:</b> {log.worked_on || "No progress update yet"}
                    </p>
                    {log.blockers && (
                      <p>
                        <b>Next / blockers:</b> {log.blockers}
                      </p>
                    )}
                  </div>
                  <div>
                    <strong>{Number(log.progress_percent) || 0}%</strong>
                    <span>Task progress</span>
                    {Number(log.linked_entries) > 0 && <small>Linked to timesheet</small>}
                  </div>
                </article>
              ))
            ) : (
              <p className="tf-muted">No daily work logs available for this week.</p>
            )}
          </section>
        </>
      )}
      {editor && (
        <TeamflowModal title="Add time entry" onClose={() => setEditor(null)} busy={busy}>
          <form onSubmit={add}>
            {error && (
              <p role="alert" className="tf-error">
                {error}
              </p>
            )}
            {autoChanged && (
              <label>
                Adjustment reason
                <input required value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
            )}
            <div className="tf-form-grid">
              <label className="tf-wide">
                Entry type
                <select
                  value={editor.entry_type}
                  onChange={(e) =>
                    setEditor({
                      ...editor,
                      entry_type: e.target.value,
                      project_id: "",
                      task_issue_id: "",
                      task_name:
                        e.target.value === "project"
                          ? ""
                          : e.target.value === "leave"
                            ? "Leave"
                            : "Training",
                    })
                  }
                >
                  <option value="project">Project</option>
                  <option value="leave">Leave</option>
                  <option value="training">Training</option>
                </select>
              </label>
              {editor.entry_type === "project" && (
                <>
                  <label className="tf-wide">
                    Project *
                    <select
                      required
                      value={editor.project_id}
                      onChange={(e) =>
                        setEditor({ ...editor, project_id: e.target.value, task_issue_id: "" })
                      }
                    >
                      <option value="">Select project</option>
                      {options.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="tf-wide">
                    Task
                    <select
                      disabled={!editor.project_id}
                      value={editor.task_issue_id}
                      onChange={(e) => {
                        const task = tasks.find((t) => String(t.id) === e.target.value);
                        setEditor({
                          ...editor,
                          task_issue_id: e.target.value,
                          task_name: task?.summary || "",
                        });
                      }}
                    >
                      <option value="">
                        {editor.project_id ? "General project work" : "Select project first"}
                      </option>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.summary}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label className="tf-wide">
                Activity *
                <input
                  required
                  maxLength={255}
                  value={editor.task_name}
                  onChange={(e) => setEditor({ ...editor, task_name: e.target.value })}
                />
              </label>
              <label className="tf-wide">
                Description
                <textarea
                  required
                  rows={4}
                  maxLength={20000}
                  value={editor.worked_on}
                  onChange={(e) => setEditor({ ...editor, worked_on: e.target.value })}
                  placeholder="Briefly describe the completed work"
                />
              </label>
            </div>
            <footer className="tf-modal-footer">
              <button
                type="button"
                className="tf-secondary"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                Cancel
              </button>
              <button disabled={busy}>Add entry</button>
            </footer>
          </form>
        </TeamflowModal>
      )}
      {review && (
        <TeamflowModal
          title={review.status === "Approved" ? "Approve timesheet?" : "Reject timesheet?"}
          busy={busy}
          onClose={() => setReview(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              perform(() => teamflowApi.reviewWeek({ ...week, ...review, reason: reviewNote }));
            }}
          >
            {error && (
              <p role="alert" className="tf-error">
                {error}
              </p>
            )}
            <p>
              {review.name} · Week {week.week_no} / {week.year} · {review.entry_ids.length} pending
              entries
            </p>
            <label>
              {review.status === "Rejected" ? "Rejection reason *" : "Review note (optional)"}
              <textarea
                required={review.status === "Rejected"}
                rows={3}
                maxLength={1000}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </label>
            <p className="tf-muted">The candidate will receive a notification after this review.</p>
            <footer className="tf-modal-footer">
              <button
                type="button"
                className="tf-secondary"
                disabled={busy}
                onClick={() => setReview(null)}
              >
                Cancel
              </button>
              <button disabled={busy}>
                {review.status === "Approved" ? "Approve timesheet" : "Reject timesheet"}
              </button>
            </footer>
          </form>
        </TeamflowModal>
      )}
      {archive && (
        <TeamflowModal title="Remove time entry?" busy={busy} onClose={() => setArchive(null)}>
          {error && (
            <p role="alert" className="tf-error">
              {error}
            </p>
          )}
          <p>
            This draft entry will be archived. Its underlying work and change history are retained.
          </p>
          <footer className="tf-modal-footer">
            <button type="button" className="tf-secondary" onClick={() => setArchive(null)}>
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() => perform(() => teamflowApi.archive("timesheets", archive.id))}
            >
              Remove entry
            </button>
          </footer>
        </TeamflowModal>
      )}
    </main>
  );
}
