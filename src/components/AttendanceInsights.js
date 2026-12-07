import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  FaCalendarAlt,
  FaCalendarCheck,
  FaClock,
  FaHistory,
  FaLayerGroup,
  FaPlaneDeparture,
  FaSearch,
  FaTimes,
  FaUserClock,
} from "react-icons/fa";
import { editAttendance, getEmployeeAttendance } from "../api/employeeApi";
import AttendanceCalendar from "./AttendanceCalendar";
import AttendanceActions from "./AttendanceActions";
const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const displayDate = (value) => {
  const [year, month, day] = String(value).split("-");
  return day ? `${day}-${month}-${year}` : value;
};
const number = (value) => Number(value) || 0;
const percentage = (count, total) => (total ? `${Math.round((count / total) * 100)}%` : "0%");
const validRange = (range) =>
  /^\d{4}-\d{2}-\d{2}$/.test(range.from) &&
  /^\d{4}-\d{2}-\d{2}$/.test(range.to) &&
  range.from <= range.to;
export function workingDaysBetween(from, to, holidays = []) {
  if (!validRange({ from, to })) return 0;
  const first = new Date(from + "T00:00:00Z"),
    last = new Date(to + "T00:00:00Z"),
    days = Math.floor((last - first) / 86400000) + 1;
  let count = Math.floor(days / 7) * 5;
  for (let i = 0; i < days % 7; i++) {
    const day = (first.getUTCDay() + i) % 7;
    if (day !== 0 && day !== 6) count++;
  }
  const closed = new Set(
    holidays
      .filter(
        (item) =>
          !number(item.is_optional) &&
          item.date >= from &&
          item.date <= to &&
          ![0, 6].includes(new Date(item.date + "T00:00:00Z").getUTCDay())
      )
      .map((item) => item.date)
  );
  return Math.max(0, count - closed.size);
}
export default function AttendanceInsights({
  employeeId,
  employeeCode,
  isOwn,
  canManage = false,
  onHide,
}) {
  const [range, setRange] = useState(() => {
    const today = new Date();
    return {
      from: dateKey(new Date(today.getFullYear(), today.getMonth() - 5, 1)),
      to: dateKey(today),
    };
  });
  const [draft, setDraft] = useState(range),
    [payload, setPayload] = useState({
      summary: {},
      trend: [],
      data: [],
      calendar: [],
      holidays: [],
      leaves: [],
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [status, setStatus] = useState("all"),
    [month, setMonth] = useState(""),
    [searchDate, setSearchDate] = useState(""),
    [chartPeriod, setChartPeriod] = useState("6");
  const [calendar, setCalendar] = useState(null),
    [calendarError, setCalendarError] = useState(""),
    [calendarLoading, setCalendarLoading] = useState(false),
    [calendarMonth, setCalendarMonth] = useState(null),
    [correction, setCorrection] = useState(null),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState("");
  const request = useRef(0),
    calendarRequest = useRef(0),
    editTrigger = useRef(null);
  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError("");
    try {
      const result = await getEmployeeAttendance(employeeId, {
        start_date: range.from,
        end_date: range.to,
        page,
        limit: pageSize,
        status,
        month,
        search_date: searchDate,
      });
      if (result.success === false) throw Error(result.message);
      if (current === request.current)
        setPayload({
          summary: {},
          trend: [],
          data: [],
          calendar: [],
          holidays: [],
          leaves: [],
          ...result,
        });
    } catch (e) {
      if (current === request.current)
        setError(e?.response?.data?.message || e.message || "Attendance could not be loaded.");
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [employeeId, range, page, pageSize, status, month, searchDate]);
  useEffect(() => {
    const sequence = request;
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  const loadCalendar = useCallback(
    async (value) => {
      setCalendarMonth(value);
      const current = ++calendarRequest.current;
      setCalendarLoading(true);
      setCalendarError("");
      try {
        const end = new Date(value.getFullYear(), value.getMonth() + 1, 0);
        const result = await getEmployeeAttendance(employeeId, {
          start_date: dateKey(value),
          end_date: dateKey(end),
          page: 1,
          limit: 1,
        });
        if (result.success === false) throw Error(result.message);
        if (current === calendarRequest.current) setCalendar(result);
      } catch (e) {
        if (current === calendarRequest.current)
          setCalendarError(e?.response?.data?.message || "Calendar could not be loaded.");
      } finally {
        if (current === calendarRequest.current) setCalendarLoading(false);
      }
    },
    [employeeId]
  );
  useEffect(
    () => () => {
      calendarRequest.current++;
    },
    []
  );
  const changed = useCallback(() => {
    load();
    if (calendarMonth) loadCalendar(calendarMonth);
  }, [load, loadCalendar, calendarMonth]);
  const summary = payload.summary || {},
    working = workingDaysBetween(range.from, range.to, payload.holidays),
    present = number(summary.present_days),
    totalHours = number(summary.total_hours),
    leaveDays = number(summary.leave_days);
  const cards = [
    [
      "Present Days",
      `${present} / ${working}`,
      `${percentage(present, working)} of Working Days`,
      FaCalendarCheck,
      "green",
    ],
    [
      "On-time Records",
      number(summary.on_time_days),
      `${percentage(number(summary.on_time_days), present)} On Time`,
      FaUserClock,
      "blue",
    ],
    [
      "Late Records",
      number(summary.late_days),
      `${percentage(number(summary.late_days), present)} Late`,
      FaHistory,
      "red",
    ],
    [
      "Half Days",
      number(summary.half_days),
      `${percentage(number(summary.half_days), working)} of Working Days`,
      FaClock,
      "purple",
    ],
    [
      "Leaves Taken",
      leaveDays,
      `${percentage(leaveDays, working)} of Working Days`,
      FaPlaneDeparture,
      "orange",
    ],
    [
      "Total Working Hours",
      `${totalHours.toLocaleString()}h`,
      `Avg. ${number(summary.average_hours).toFixed(1)}h / day`,
      FaLayerGroup,
      "purple",
    ],
  ];
  const chart = useMemo(() => {
    const until = new Date(range.to + "T00:00:00");
    const cutoff =
      chartPeriod === "all"
        ? range.from
        : dateKey(new Date(until.getFullYear(), until.getMonth() - number(chartPeriod) + 1, 1));
    const rows = (payload.trend || [])
      .filter((row) => row.date >= cutoff && row.date <= range.to)
      .map((row) => ({ ...row, hours: number(row.hours) }));
    if (!rows.length) return [];
    const from = range.from > cutoff ? range.from : cutoff;
    const first = new Date(from + "T00:00:00"),
      last = new Date(range.to + "T00:00:00");
    if ((last - first) / 86400000 > 366) return rows;
    const map = new Map(rows.map((row) => [row.date, row])),
      days = [];
    for (const day = first; day <= last; day.setDate(day.getDate() + 1)) {
      const key = dateKey(day);
      days.push(map.get(key) || { date: key, hours: 0 });
    }
    return days;
  }, [payload.trend, range, chartPeriod]);
  const months = useMemo(() => {
    const items = [];
    const cursor = new Date(range.from + "T00:00:00");
    cursor.setDate(1);
    for (let i = 0; i < 600 && dateKey(cursor) <= range.to; i++) {
      items.push({
        value: dateKey(cursor).slice(0, 7),
        label: cursor.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return items;
  }, [range]);
  const total = number(payload.pagination?.total ?? payload.total),
    currentPage = number(payload.pagination?.page ?? page) || 1,
    totalPages = Math.max(
      1,
      number(payload.pagination?.total_pages) || Math.ceil(total / pageSize)
    );
  const pages = Array.from(
    { length: Math.min(5, totalPages) },
    (_, i) => Math.min(Math.max(1, currentPage - 2), Math.max(1, totalPages - 4)) + i
  );
  const filter = (setter, value) => {
    setter(value);
    setPage(1);
  };
  const applyRange = (e) => {
    e.preventDefault();
    if (!validRange(draft)) {
      setError("Choose a valid date range. From must be on or before To.");
      return;
    }
    setPage(1);
    setMonth("");
    setSearchDate("");
    setRange({ ...draft });
  };
  const closeEditor = () => {
    if (saving) return;
    setCorrection(null);
    setSaveError("");
    requestAnimationFrame(() => editTrigger.current?.focus());
  };
  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!correction.time_in || !correction.time_out || correction.time_out <= correction.time_in) {
      setSaveError("Time out must be after time in, in Eastern Time.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const result = await editAttendance(correction.row.id, {
        time_in: correction.time_in,
        time_out: correction.time_out,
        notes: correction.notes,
      });
      if (result.success === false) throw Error(result.message);
      setCorrection(null);
      changed();
      requestAnimationFrame(() => editTrigger.current?.focus());
    } catch (e) {
      setSaveError(e?.response?.data?.message || e.message || "Attendance could not be corrected.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section
      className="attendance-insights-reference"
      aria-label="Attendance insights report"
      aria-busy={loading}
    >
      <header className="insights-heading">
        <div className="insights-title">
          <span>
            <FaCalendarAlt />
          </span>
          <div>
            <h2>Attendance Insights</h2>
            <p>Track working hours, punctuality, leaves and daily attendance history.</p>
          </div>
        </div>
        <form className="insights-range" onSubmit={applyRange}>
          <label>
            From
            <input
              aria-label="Attendance from date"
              type="date"
              required
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            To
            <input
              aria-label="Attendance to date"
              type="date"
              required
              min={draft.from}
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <button type="submit" disabled={loading}>
            Apply
          </button>
          {onHide && (
            <button
              type="button"
              className="insights-close"
              aria-label="Hide Attendance Report"
              title="Hide report"
              onClick={onHide}
            >
              <FaTimes />
            </button>
          )}
        </form>
      </header>
      {error && (
        <div className="insights-feedback" role="alert">
          {error}
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      )}
      {loading && (
        <p role="status" className="insights-loading">
          Loading attendance...
        </p>
      )}
      <div className="insights-summary">
        {cards.map(([label, value, note, Icon, color]) => (
          <article key={label} className={`insights-stat ${color}`}>
            <span className="insights-stat-icon">
              <Icon />
            </span>
            <div>
              <h3>{label}</h3>
              <strong>{value}</strong>
              <small>{note}</small>
            </div>
            <span className="insights-mini-bars" aria-hidden="true">
              {[1, 2, 3, 4].map((i) => (
                <i key={i} style={{ height: `${i * 4 + 3}px` }} />
              ))}
            </span>
          </article>
        ))}
      </div>
      <div className="insights-middle">
        <section className="insights-trend insights-card">
          <header>
            <h3>
              <span>
                <FaHistory />
              </span>
              Attendance Trend (Daily Working Hours)
            </h3>
            <select
              aria-label="Attendance trend period"
              value={chartPeriod}
              onChange={(e) => setChartPeriod(e.target.value)}
            >
              <option value="6">Last 6 Months</option>
              <option value="3">Last 3 Months</option>
              <option value="1">Last Month</option>
              <option value="all">Selected Range</option>
            </select>
          </header>
          <div className="insights-chart">
            {chart.length ? (
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={chart} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient
                      id={`attendance-hours-${employeeId}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#8547ff" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#8547ff" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#e8edf8" />
                  <XAxis
                    dataKey="date"
                    minTickGap={30}
                    tick={{ fontSize: 10, fill: "#7c8aaa" }}
                    tickFormatter={(value) =>
                      new Date(value + "T00:00:00").toLocaleDateString("en-US", {
                        month: "short",
                        day: "2-digit",
                      })
                    }
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, "auto"]}
                    unit="h"
                    tick={{ fontSize: 10, fill: "#7c8aaa" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={displayDate}
                    formatter={(value) => [`${value} hours`, "Working Hours"]}
                    contentStyle={{ borderRadius: 8, fontSize: 11 }}
                  />
                  <Area
                    type="linear"
                    dataKey="hours"
                    stroke="none"
                    fill={`url(#attendance-hours-${employeeId})`}
                    tooltipType="none"
                  />
                  <ReferenceLine
                    y={number(summary.average_hours)}
                    stroke="#a6afc5"
                    strokeDasharray="3 3"
                  />
                  <Line
                    type="linear"
                    dataKey="hours"
                    stroke="#8547ff"
                    strokeWidth={2}
                    dot={{ r: 2, fill: "#fff", strokeWidth: 1 }}
                    activeDot={{ r: 4 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="insights-empty">No working-hour records in this period.</div>
            )}
          </div>
          <footer className="insights-chart-legend">
            <span>
              <i />
              Working Hours
            </span>
            <span className="average">
              <i />
              Average Hours
            </span>
          </footer>
        </section>
        <div className="insights-calendar insights-card">
          <AttendanceCalendar
            compact
            loading={calendarLoading}
            employeeId={employeeId}
            initialMonth={range.to}
            onMonthChange={loadCalendar}
            records={calendar?.calendar || payload.calendar}
            holidays={calendar?.holidays || payload.holidays}
            leaves={calendar?.leaves || payload.leaves}
            canManage={canManage}
            onChanged={changed}
          />
          {calendarError && (
            <p role="alert" className="insights-feedback">
              {calendarError}
              <button type="button" onClick={() => calendarMonth && loadCalendar(calendarMonth)}>
                Retry calendar
              </button>
            </p>
          )}
        </div>
        <div className="insights-holidays insights-card">
          {canManage ? (
            <AttendanceActions
              compactHolidays
              holidayYear={Number(range.to.slice(0, 4))}
              showLeave={false}
              showClock={false}
              canManage
              employeeCode={employeeCode}
              isOwn={isOwn}
              onChanged={changed}
            />
          ) : (
            <>
              <h3>
                <span>
                  <FaCalendarAlt />
                </span>
                Company Holidays
              </h3>
              <div className="insights-readonly-holidays">
                {payload.holidays?.length ? (
                  payload.holidays.map((item) => (
                    <span key={item.id || item.date}>
                      <i />
                      {displayDate(item.date)} <strong>{item.name}</strong>
                    </span>
                  ))
                ) : (
                  <p>No company holidays in this date range.</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <section className="insights-history insights-card">
        <header>
          <h3>
            <span>
              <FaCalendarAlt />
            </span>
            Recent Attendance
          </h3>
          <div className="insights-history-filters">
            <select
              aria-label="Attendance status"
              value={status}
              onChange={(e) => filter(setStatus, e.target.value)}
            >
              {[
                ["all", "All Status"],
                ["on_time", "On Time"],
                ["late", "Late"],
                ["half_day", "Half Day"],
                ["working", "Working"],
                ["completed", "Completed"],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Attendance month"
              value={month}
              onChange={(e) => filter(setMonth, e.target.value)}
            >
              <option value="">All Months</option>
              {months.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <label>
              <FaSearch />
              <input
                type="date"
                aria-label="Search attendance by date"
                value={searchDate}
                onChange={(e) => filter(setSearchDate, e.target.value)}
              />
            </label>
          </div>
        </header>
        <div className="insights-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date (ET)</th>
                <th>Day</th>
                <th>Time In</th>
                <th>Time Out</th>
                <th>Hours</th>
                <th>Day Status</th>
                <th>Punctuality</th>
                {canManage && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {(payload.data || []).map((row) => (
                <tr key={row.id}>
                  <td>{displayDate(row.date)}</td>
                  <td>
                    {new Date(row.date + "T00:00:00").toLocaleDateString("en-US", {
                      weekday: "short",
                    })}
                  </td>
                  <td>{row.time_in || "?"}</td>
                  <td>{row.time_out === "00:00:00" ? "Working" : row.time_out || "?"}</td>
                  <td>{number(row.hours).toFixed(2).replace(/\.00$/, "")} h</td>
                  <td>
                    <span className={`insights-day-status ${row.work_status || "completed"}`}>
                      <i />
                      {(row.work_status || "completed").replaceAll("_", " ")}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`insights-punctuality ${number(row.status) === 1 ? "on-time" : "late"}`}
                    >
                      <i />
                      {number(row.status) === 1 ? "On Time" : "Late"}
                    </span>
                  </td>
                  {canManage && (
                    <td>
                      <button
                        type="button"
                        className="insights-edit"
                        onClick={(e) => {
                          editTrigger.current = e.currentTarget;
                          setSaveError("");
                          setCorrection({
                            row,
                            time_in: row.time_in?.slice(0, 5) || "",
                            time_out:
                              row.time_out === "00:00:00" ? "" : row.time_out?.slice(0, 5) || "",
                            notes: row.notes || "",
                          });
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && !payload.data?.length && (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="insights-empty">
                    No attendance records match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer className="insights-pagination">
          <label>
            Rows
            <select
              aria-label="Attendance rows per page"
              value={pageSize}
              onChange={(e) => filter(setPageSize, Number(e.target.value))}
            >
              {[5, 10, 20, 50].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <span>
            {total
              ? `${(currentPage - 1) * pageSize + 1}?${Math.min(currentPage * pageSize, total)} of ${total}`
              : "0 records"}
          </span>
          <nav aria-label="Recent attendance pages">
            <button
              type="button"
              disabled={loading || currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              ? Previous
            </button>
            {pages.map((value) => (
              <button
                type="button"
                key={value}
                aria-label={`Attendance page ${value}`}
                aria-current={value === currentPage ? "page" : undefined}
                disabled={loading}
                onClick={() => setPage(value)}
              >
                {value}
              </button>
            ))}
            <button
              type="button"
              disabled={loading || currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Next ?
            </button>
          </nav>
        </footer>
      </section>
      {correction &&
        createPortal(
          <div className="insights-correction-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="insights-correction-title"
              onKeyDown={(e) => {
                if (e.key === "Escape") closeEditor();
                if (e.key === "Tab") {
                  const controls = [
                    ...e.currentTarget.querySelectorAll(
                      "button:not(:disabled),input:not(:disabled),textarea:not(:disabled)"
                    ),
                  ];
                  if (!controls.length) {
                    e.preventDefault();
                    return;
                  }
                  const first = controls[0],
                    last = controls.at(-1);
                  if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                  } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                  }
                }
              }}
            >
              <header>
                <h2 id="insights-correction-title">Edit Attendance</h2>
                <button
                  type="button"
                  aria-label="Close attendance editor"
                  disabled={saving}
                  onClick={closeEditor}
                >
                  <FaTimes />
                </button>
              </header>
              <p>
                {displayDate(correction.row.date)} ? Eastern Time. Hours and half-day status are
                recalculated.
              </p>
              <form onSubmit={save}>
                <label>
                  Time In (ET)
                  <input
                    autoFocus
                    disabled={saving}
                    required
                    type="time"
                    value={correction.time_in}
                    onChange={(e) => setCorrection({ ...correction, time_in: e.target.value })}
                  />
                </label>
                <label>
                  Time Out (ET)
                  <input
                    disabled={saving}
                    required
                    type="time"
                    value={correction.time_out}
                    onChange={(e) => setCorrection({ ...correction, time_out: e.target.value })}
                  />
                </label>
                <label>
                  Correction Reason
                  <textarea
                    disabled={saving}
                    required
                    value={correction.notes}
                    onChange={(e) => setCorrection({ ...correction, notes: e.target.value })}
                  />
                </label>
                {saveError && <p role="alert">{saveError}</p>}
                <footer>
                  <button type="button" disabled={saving} onClick={closeEditor}>
                    Cancel
                  </button>
                  <button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Correction"}
                  </button>
                </footer>
              </form>
            </section>
          </div>,
          document.body
        )}
    </section>
  );
}
