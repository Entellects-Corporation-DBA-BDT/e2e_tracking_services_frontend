import AttendanceCorrectionModal from "./AttendanceCorrectionModal";
import ProjectIdentity from "./ProjectIdentity";
import { useCallback, useEffect, useState } from "react";
import { FaCalendarAlt, FaClock, FaPlay, FaStop, FaTasks } from "react-icons/fa";
import TeamflowModal from "./TeamflowModal";
import { teamflowApi, teamflowMessage } from "./api";

export const easternMonth = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .slice(0, 7);
export const elapsedLabel = (seconds) => {
  const n = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(n / 3600)).padStart(2, "0")}:${String(Math.floor(n / 60) % 60).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};
export function useCandidateAttendance(candidateId, enabled) {
  const [month, setMonth] = useState(easternMonth),
    [data, setData] = useState(null),
    [projects, setProjects] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    if (!enabled || !candidateId) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([
      teamflowApi.insights({ candidate_id: candidateId, month }, controller.signal),
      teamflowApi.options("teamflow_attendance", controller.signal),
    ])
      .then(([result, options]) => {
        if (active) {
          setData({ ...result.data, received_at: Date.now() });
          setProjects(options.data.projects || []);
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
  }, [candidateId, enabled, month, version]);
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(reload, 60000);
    window.addEventListener("e2e-attendance-changed", reload);
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("e2e-attendance-changed", reload);
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [enabled, reload]);
  useEffect(() => {
    const open = data?.open_session;
    if (!open) return;
    const remaining = Math.max(
      0,
      ((data.max_session_seconds || 32400) - Number(open.duration_seconds || 0)) * 1000 -
        (Date.now() - data.received_at)
    );
    const timer = setTimeout(reload, remaining + 100);
    return () => clearTimeout(timer);
  }, [data, reload]);
  return { month, setMonth, data, projects, error, loading, reload };
}
export function CandidateWorkSwitch({ attendance, onViewAttendance }) {
  const { data, projects, error, loading, reload } = attendance,
    [mode, setMode] = useState(""),
    [form, setForm] = useState({}),
    [busy, setBusy] = useState(false),
    [saveError, setSaveError] = useState(""),
    [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const open = data?.open_session;
  const start = (next) => {
    setSaveError("");
    setForm({
      project_id: "",
      module_name: open?.module_name || "",
      working_on: open?.working_on || "",
      worked_on: open?.worked_on || "",
      progress_percent: open?.progress_percent || 0,
      blockers: open?.blockers || "",
    });
    setMode(next);
  };
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setSaveError("");
    try {
      if (mode === "work") await teamflowApi.updateWork(form);
      else await teamflowApi.clock({ ...form, action: mode });
      setMode("");
      reload();
      window.dispatchEvent(new Event("e2e-attendance-changed"));
    } catch (e) {
      setSaveError(teamflowMessage(e));
      reload();
    } finally {
      setBusy(false);
    }
  };
  const duration = Math.min(
    data?.max_session_seconds || 32400,
    (Number(open?.duration_seconds) || 0) +
      (open ? Math.max(0, (tick - (data?.received_at || tick)) / 1000) : 0)
  );
  return (
    <>
      <section
        className={"tf-work-switch " + (open ? "is-working" : "")}
        aria-label="Candidate work attendance"
      >
        <div className="tf-work-icon">
          <FaClock />
        </div>
        <div className="tf-work-caption">
          <small>MY WORKDAY · US EASTERN TIME</small>
          <h2>{open ? "You are clocked in" : "Ready to start your workday?"}</h2>
          <p>
            {open
              ? `${open.project_name || "Project"} · ${open.module_name}`
              : "Add your work plan to clock in. Sessions automatically end after 9 hours."}
          </p>
        </div>
        <strong className="tf-work-timer">{elapsedLabel(duration)}</strong>
        <div className="tf-work-controls">
          {data?.can_clock && (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(open)}
              aria-label="Work attendance"
              className="tf-clock-toggle"
              disabled={busy || loading}
              onClick={() => start(open ? "out" : "in")}
            >
              <span />
              <b>{open ? "Clock Out" : "Clock In"}</b>
            </button>
          )}
          {open && data?.can_clock && (
            <button type="button" className="tf-secondary" onClick={() => start("work")}>
              <FaTasks />
              Update work
            </button>
          )}
          {onViewAttendance && (
            <button type="button" className="tf-secondary" onClick={onViewAttendance}>
              <FaCalendarAlt />
              Attendance
            </button>
          )}
        </div>
      </section>
      {error && (
        <p role="alert" className="tf-error">
          {error}
        </p>
      )}
      {mode && (
        <TeamflowModal
          title={
            mode === "in"
              ? "Start your workday"
              : mode === "out"
                ? "Complete work & clock out"
                : "Update daily work progress"
          }
          busy={busy}
          onClose={() => setMode("")}
        >
          <form onSubmit={submit}>
            {saveError && (
              <p role="alert" className="tf-error">
                {saveError}
              </p>
            )}
            <p className="tf-muted">
              {mode === "in"
                ? "Your attendance starts after you submit this work plan."
                : "Record what you completed. Hours come from your recorded clock times."}
            </p>
            <div className="tf-form-grid">
              {mode === "in" ? (
                <>
                  <label>
                    Project *
                    <select
                      required
                      value={form.project_id}
                      onChange={(e) => setForm({ ...form, project_id: e.target.value })}
                    >
                      <option value="">Select assigned project</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Module / task *
                    <input
                      required
                      maxLength={100}
                      value={form.module_name}
                      onChange={(e) => setForm({ ...form, module_name: e.target.value })}
                    />
                  </label>
                  <label className="tf-wide">
                    Planned work *
                    <textarea
                      required
                      rows={4}
                      maxLength={20000}
                      value={form.working_on}
                      onChange={(e) => setForm({ ...form, working_on: e.target.value })}
                    />
                  </label>
                  {!projects.length && (
                    <p className="tf-error tf-wide">
                      No project is assigned yet. Ask your administrator to assign a project.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <label className="tf-wide">
                    Completed work *
                    <textarea
                      required
                      rows={4}
                      maxLength={20000}
                      value={form.worked_on}
                      onChange={(e) => setForm({ ...form, worked_on: e.target.value })}
                    />
                  </label>
                  <label>
                    Task progress (%)
                    <input
                      required
                      type="number"
                      min="0"
                      max="100"
                      value={form.progress_percent}
                      onChange={(e) => setForm({ ...form, progress_percent: e.target.value })}
                    />
                  </label>
                  <label>
                    Blockers / next steps (optional)
                    <textarea
                      rows={2}
                      maxLength={5000}
                      value={form.blockers}
                      onChange={(e) => setForm({ ...form, blockers: e.target.value })}
                    />
                  </label>
                </>
              )}
            </div>
            <footer className="tf-modal-footer">
              <button
                type="button"
                className="tf-secondary"
                disabled={busy}
                onClick={() => setMode("")}
              >
                Cancel
              </button>
              <button disabled={busy || (mode === "in" && !projects.length)}>
                {mode === "in" ? <FaPlay /> : mode === "out" ? <FaStop /> : <FaTasks />}
                {busy
                  ? "Saving…"
                  : mode === "in"
                    ? "Save work plan & clock in"
                    : mode === "out"
                      ? "Save work & clock out"
                      : "Save progress"}
              </button>
            </footer>
          </form>
        </TeamflowModal>
      )}
    </>
  );
}
export function CandidateAttendancePanel({ attendance }) {
  const { data, month, setMonth, loading } = attendance,
    [selected, setSelected] = useState(""),
    [page, setPage] = useState(1),
    [limit, setLimit] = useState(5),
    [correction, setCorrection] = useState(null);
  useEffect(() => {
    setSelected("");
    setPage(1);
  }, [month]);
  if (!data) return <p role="status">Loading attendance…</p>;
  const days = data.days || [],
    allRows = data.sessions || [],
    rows = selected
      ? allRows.filter((row) =>
          (days.find((day) => day.date === selected)?.session_ids || []).includes(Number(row.id))
        )
      : allRows,
    pages = Math.max(1, Math.ceil(rows.length / limit)),
    current = Math.min(page, pages),
    display = rows.slice((current - 1) * limit, current * limit);
  const shift = (offset) => {
    const d = new Date(month + "-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + offset);
    setMonth(d.toISOString().slice(0, 7));
  };
  return (
    <section className="tf-attendance-insights">
      <header className="tf-insights-heading">
        <div>
          <h2>Attendance Insights</h2>
          <p>Daily work, recorded hours and progress · US Eastern Time (ET)</p>
        </div>
        <div>
          <button
            type="button"
            className="tf-secondary"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            ‹
          </button>
          <label>
            Month
            <input
              aria-label="Attendance month"
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="tf-secondary"
            aria-label="Next month"
            onClick={() => shift(1)}
          >
            ›
          </button>
        </div>
      </header>
      {loading && <p role="status">Refreshing attendance…</p>}
      <div className="tf-insight-stats">
        {[
          ["Days worked", data.summary?.days_worked],
          ["Recorded hours", `${data.summary?.total_hours || 0} h`],
          ["Completed sessions", data.summary?.completed_sessions],
          ["Company holidays", data.summary?.holidays],
        ].map(([title, value]) => (
          <article key={title}>
            <small>{title}</small>
            <strong>{value || 0}</strong>
          </article>
        ))}
      </div>
      <div className="tf-insight-grid">
        <section className="tf-insight-card">
          <h3>Daily working hours</h3>
          <svg viewBox="0 0 620 190" role="img" aria-label="Recorded working hours by date">
            <line x1="22" y1="150" x2="608" y2="150" stroke="currentColor" opacity=".2" />
            {days.map((day, i) => {
              const max = Math.max(8, ...days.map((d) => d.hours)),
                height = (day.hours / max) * 120;
              return (
                <g key={day.date}>
                  <rect
                    x={25 + i * 18.5}
                    y={150 - height}
                    width="10"
                    height={Math.max(1, height)}
                    rx="3"
                    fill={day.hours ? "#7960ec" : "#dce5f5"}
                  >
                    <title>
                      {day.date}: {day.hours} hours
                    </title>
                  </rect>
                  {(i % 5 === 0 || i === days.length - 1) && (
                    <text x={25 + i * 18.5} y="172" fontSize="11" fill="currentColor">
                      {i + 1}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <p className="tf-muted">
            Hours use recorded sessions. Missed clock-outs end automatically after 9 hours; an
            administrator can correct actual times.
          </p>
          <h3>Timesheet activity</h3>
          {data.timesheets?.length ? (
            data.timesheets.map((t) => (
              <div className="tf-timesheet-summary" key={t.id}>
                <span>
                  Week {t.week_no}, {t.year} · {t.total_hours} h
                </span>
                <b className="tf-status">{t.status}</b>
              </div>
            ))
          ) : (
            <p className="tf-muted">
              Your first completed session creates a draft weekly timesheet.
            </p>
          )}
        </section>
        <section className="tf-insight-card">
          <div className="tf-calendar-heading">
            <h3>Attendance calendar</h3>
            {selected && (
              <button
                type="button"
                className="tf-secondary"
                onClick={() => {
                  setSelected("");
                  setPage(1);
                }}
              >
                All days
              </button>
            )}
          </div>
          <div className="tf-calendar-grid">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <small key={day}>{day}</small>
            ))}
            {Array.from({ length: new Date(month + "-01T12:00:00Z").getUTCDay() }, (_, i) => (
              <span key={"blank" + i} />
            ))}
            {days.map((day) => (
              <button
                type="button"
                key={day.date}
                aria-label={`${day.date}: ${day.status}, ${day.hours} hours${day.holiday ? ", " + day.holiday : ""}`}
                aria-pressed={selected === day.date}
                className={`tf-calendar-day ${day.status.toLowerCase().replaceAll(" ", "-")} ${selected === day.date ? "selected" : ""}`}
                onClick={() => {
                  setSelected(day.date);
                  setPage(1);
                }}
              >
                <b>{Number(day.date.slice(-2))}</b>
                <small>{day.hours ? `${day.hours}h` : day.holiday ? "Holiday" : "·"}</small>
              </button>
            ))}
          </div>
          <p className="tf-calendar-legend">
            <span>● Worked</span>
            <span>● Working</span>
            <span>● Holiday</span>
            <span>● No entry</span>
          </p>
        </section>
      </div>
      <section className="tf-insight-card">
        <h3>{selected ? `Work details · ${selected}` : "Recent attendance & daily work"}</h3>
        <div className="tf-table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Date (ET)",
                  "Project / module",
                  "Login",
                  "Logout",
                  "Hours",
                  "Progress",
                  "Work details",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {display.length ? (
                display.map((row) => (
                  <tr key={row.id}>
                    <td>{row.login_time?.slice(0, 10)}</td>
                    <td>
                      <ProjectIdentity
                        project={
                          (attendance.projects || []).find(
                            (p) => String(p.id) === String(row.project_id)
                          ) || row
                        }
                        name={row.project_name}
                        compact
                      />
                      <small>{row.module_name}</small>
                    </td>
                    <td>{row.login_time?.slice(11)}</td>
                    <td>
                      {row.logout_time
                        ? row.logout_time.slice(11)
                        : row.clock_source === "profile"
                          ? "Working"
                          : "Needs review"}
                    </td>
                    <td>{(Number(row.duration_seconds || 0) / 3600).toFixed(2)}</td>
                    <td>
                      <span className="tf-progress-track">
                        <i style={{ width: `${Number(row.progress_percent) || 0}%` }} />
                      </span>
                      {Number(row.progress_percent) || 0}%
                    </td>
                    <td>
                      <details>
                        <summary>View work</summary>
                        <p>
                          <b>Attendance:</b> {row.status || "Recorded"}
                        </p>
                        {data.can_manage && (
                          <button
                            type="button"
                            className="tf-secondary"
                            onClick={() => setCorrection(row)}
                          >
                            Correct attendance
                          </button>
                        )}
                        <p>
                          <b>Plan:</b> {row.working_on || "—"}
                        </p>
                        <p>
                          <b>Completed:</b> {row.worked_on || "—"}
                        </p>
                        {row.blockers && (
                          <p>
                            <b>Next / blockers:</b> {row.blockers}
                          </p>
                        )}
                      </details>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>No attendance entries for this selection.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer className="tf-pagination">
          <label>
            Rows
            <select
              aria-label="Attendance rows"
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
            {rows.length} sessions · Page {current} of {pages}
          </span>
          <div>
            <button
              type="button"
              className="tf-secondary"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="tf-secondary"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        </footer>
      </section>
      {correction && (
        <AttendanceCorrectionModal
          row={correction}
          onClose={() => setCorrection(null)}
          onSaved={attendance.reload}
        />
      )}
    </section>
  );
}
