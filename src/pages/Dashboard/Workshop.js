import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FaUsers,
  FaCalendarAlt,
  FaChalkboardTeacher,
  FaCamera,
  FaPlus,
  FaSearch,
  FaTimes,
  FaFileExcel,
  FaEye,
  FaEdit,
  FaTrash,
  FaUpload,
  FaChevronLeft,
  FaChevronRight,
  FaCheckCircle,
} from "react-icons/fa";
import { useTheme } from "../../auth/ThemeContext";
import {
  workshopOptions,
  workshopList,
  workshopSave,
  workshopDelete,
  workshopExport,
  workshopPhoto,
} from "../../api/workshopApi";
import {
  workshopDay,
  workshopDate,
  workshopToday,
  downloadWorkshopWorkbook,
} from "../../utils/workshopTools";
import "./Workshop.css";
const emptyFilters = {
  search: "",
  position_id: "",
  presenter_id: "",
  attendee_id: "",
  start_date: "",
  end_date: "",
};
const personLabel = (u) =>
  u ? [u.employee_name || u.name, u.company_name].filter(Boolean).join(" - ") : "";
const message = (e) => e?.response?.data?.message || e.message || "Please try again.";
function Modal({ title, onClose, busy = false, children }) {
  const dark = useTheme()?.darkMode;
  const id = useId(),
    ref = useRef(null),
    close = useRef(onClose),
    locked = useRef(busy);
  close.current = onClose;
  locked.current = busy;
  useEffect(() => {
    const previous = document.activeElement,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        ref.current?.querySelectorAll(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]"
        ) || []
      );
    focusable()[0]?.focus();
    const key = (e) => {
      if (e.key === "Escape" && !locked.current) close.current();
      if (e.key === "Tab") {
        const nodes = focusable(),
          first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return createPortal(
    <div className={"ws-overlay" + (dark ? " ws-dark" : "")}>
      <section ref={ref} className="ws-modal" role="dialog" aria-modal="true" aria-labelledby={id}>
        <header>
          <div>
            <small>PEOPLE & WORKPLACE</small>
            <h2 id={id}>{title}</h2>
          </div>
          <button
            type="button"
            className="ws-icon"
            aria-label="Close workshop dialog"
            disabled={busy}
            onClick={onClose}
          >
            <FaTimes />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body
  );
}
function Photo({ photo }) {
  const [url, setUrl] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl,
      active = true;
    workshopPhoto(photo.id, controller.signal)
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.id]);
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" title="Open full-size meeting photo">
      <img src={url} alt={photo.original_name || "Meeting photo"} />
    </a>
  ) : (
    <div className="ws-photo-placeholder">{failed ? "Photo unavailable" : "Loading photo..."}</div>
  );
}
function MeetingForm({ item, options, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => ({
    meeting_date: item?.meeting_date || workshopToday(),
    position_id: String(item?.position_id ?? "0"),
    topic: item?.topic || "",
    presenter_id: String(item?.presenter_id || ""),
    remarks: item?.remarks || "",
    attendee_ids: item?.attendees.map((a) => String(a.id)) || [],
  }));
  const [keep, setKeep] = useState(item?.photos || []),
    [files, setFiles] = useState([]),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const limits = options.limits,
    canUpload = options.permissions.upload,
    urls = useRef([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);
  const update = (key, value) =>
    setDraft((current) => {
      if (key !== "position_id") return { ...current, [key]: value };
      const allowed = new Set(
        options.users
          .filter((u) => value === "0" || String(u.position_id) === value)
          .map((u) => String(u.id))
      );
      return {
        ...current,
        position_id: value,
        presenter_id: allowed.has(current.presenter_id) ? current.presenter_id : "",
        attendee_ids: current.attendee_ids.filter((id) => allowed.has(id)),
      };
    });
  const toggle = (id) =>
    setDraft((current) => ({
      ...current,
      attendee_ids: current.attendee_ids.includes(id)
        ? current.attendee_ids.filter((v) => v !== id)
        : [...current.attendee_ids, id],
    }));
  function addPhotos(list) {
    const chosen = Array.from(list || []);
    if (!chosen.length) return;
    setError("");
    if (keep.length + files.length + chosen.length > limits.max_photos) {
      setError(`Maximum ${limits.max_photos} photos per meeting.`);
      return;
    }
    if (
      chosen.some(
        (f) =>
          !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
          f.size > limits.max_file_bytes ||
          !f.size
      )
    ) {
      setError(
        `Use JPG, PNG or WebP photos up to ${(limits.max_file_bytes / 1048576).toFixed(1)} MB each.`
      );
      return;
    }
    if (
      [...files.map((v) => v.file), ...chosen].reduce((n, f) => n + f.size, 0) >
      limits.max_total_bytes
    ) {
      setError("Selected photos exceed the total upload limit.");
      return;
    }
    const next = chosen.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { file, url, id: crypto.randomUUID() };
    });
    setFiles((current) => [...current, ...next]);
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (draft.attendee_ids.length > 200) {
      setError("Select no more than 200 attendees.");
      return;
    }
    if (!draft.attendee_ids.length) {
      setError("Select at least one attendee.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const form = new FormData();
      for (const [key, value] of Object.entries(draft))
        form.append(key, Array.isArray(value) ? JSON.stringify(value) : value);
      form.append("keep_photo_ids", JSON.stringify(keep.map((p) => p.id)));
      form.append("photo_count", String(files.length));
      files.forEach((p) => form.append("photos[]", p.file));
      await workshopSave(item?.id, form);
      onSaved(item ? "Meeting updated." : "Meeting added.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const teamUsers = options.users.filter(
    (u) => draft.position_id === "0" || String(u.position_id) === draft.position_id
  );
  const people = teamUsers.filter((u) =>
    `${personLabel(u)} ${u.position_name}`.toLowerCase().includes(search.toLowerCase())
  );
  return (
    <Modal
      title={item ? "Edit workshop meeting" : "Add workshop meeting"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit}>
        <div className="ws-modal-body">
          {error && (
            <div className="ws-alert" role="alert">
              {error}
            </div>
          )}
          <div className="ws-form-grid">
            <label>
              Meeting date
              <input
                type="date"
                required
                value={draft.meeting_date}
                disabled={busy}
                onChange={(e) => update("meeting_date", e.target.value)}
              />
              <small>{workshopDay(draft.meeting_date) || "Day is calculated automatically"}</small>
            </label>
            <label>
              Team / position
              <select
                required
                value={draft.position_id}
                disabled={busy}
                onChange={(e) => update("position_id", e.target.value)}
              >
                <option value="">Select team</option>
                <option value="0">All teams</option>
                {options.positions
                  .filter((p) => p.status === "Active" || String(p.id) === draft.position_id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.position_name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="ws-span">
              Meeting topic
              <input
                required
                maxLength={200}
                placeholder="What did the team discuss?"
                value={draft.topic}
                disabled={busy}
                onChange={(e) => update("topic", e.target.value)}
              />
            </label>
            <label className="ws-span">
              Meeting presenter
              <select
                required
                value={draft.presenter_id}
                disabled={busy}
                onChange={(e) => {
                  const id = e.target.value;
                  setDraft((d) => ({
                    ...d,
                    presenter_id: id,
                    attendee_ids:
                      id && !d.attendee_ids.includes(id) ? [...d.attendee_ids, id] : d.attendee_ids,
                  }));
                }}
              >
                <option value="">Select who led the meeting</option>
                {teamUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {personLabel(u)} - {u.position_name}
                  </option>
                ))}
              </select>
              <small>The presenter is included in the attendee list.</small>
            </label>
          </div>
          <section className="ws-form-section">
            <div className="ws-section-title">
              <h3>
                <FaUsers /> Meeting attendees
              </h3>
              <span>{draft.attendee_ids.length} selected</span>
            </div>
            <div className="ws-people-toolbar">
              <input
                aria-label="Search meeting attendees"
                placeholder="Search employee, company or position..."
                value={search}
                disabled={busy}
                onChange={(e) => setSearch(e.target.value)}
              />
              <small>
                {draft.position_id === "0"
                  ? "All working employees"
                  : "Employees in the selected team"}
              </small>
            </div>
            <div className="ws-selected">
              {draft.attendee_ids.map((id) => (
                <span key={id}>
                  {personLabel(options.users.find((u) => String(u.id) === id)) || "User #" + id}
                  <button
                    type="button"
                    aria-label={"Remove attendee " + id}
                    disabled={busy || id === draft.presenter_id}
                    onClick={() => toggle(id)}
                  >
                    <FaTimes />
                  </button>
                </span>
              ))}
            </div>
            <div className="ws-people">
              {people.map((u) => (
                <label className="ws-person" key={u.id}>
                  <input
                    type="checkbox"
                    checked={draft.attendee_ids.includes(String(u.id))}
                    disabled={
                      busy ||
                      String(u.id) === draft.presenter_id ||
                      (u.status !== "Active" && !draft.attendee_ids.includes(String(u.id)))
                    }
                    onChange={() => toggle(String(u.id))}
                  />
                  <span className="ws-avatar">{u.name.slice(0, 1)}</span>
                  <span>
                    <b>{u.employee_name || u.name}</b>
                    {u.company_name && <small className="ws-company">{u.company_name}</small>}
                    <small>
                      {u.position_name}
                      {u.status !== "Active" ? " ? " + u.status : ""}
                    </small>
                  </span>
                </label>
              ))}
              {!people.length && <p>No users match your search.</p>}
            </div>
          </section>
          <section className="ws-form-section">
            <div className="ws-section-title">
              <h3>
                <FaCamera /> Meeting photos
              </h3>
              <span>Optional</span>
            </div>
            {canUpload ? (
              <label className="ws-upload">
                <FaUpload />
                <strong>Add photos from this meeting</strong>
                <small>
                  JPG / PNG / WebP ? Up to {limits.max_photos} photos ?{" "}
                  {(limits.max_file_bytes / 1048576).toFixed(1)} MB each ?{" "}
                  {(limits.max_total_bytes / 1048576).toFixed(1)} MB total
                </small>
                <input
                  aria-label="Upload meeting photos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={busy}
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            ) : (
              <p>Photo changes require Workshop upload permission.</p>
            )}
            <div className="ws-photo-grid">
              {keep.map((p) => (
                <div className="ws-photo-tile" key={p.id}>
                  <Photo photo={p} />
                  {canUpload && (
                    <button
                      type="button"
                      className="ws-remove-photo"
                      aria-label={"Remove saved photo " + p.id}
                      disabled={busy}
                      onClick={() => setKeep((current) => current.filter((x) => x.id !== p.id))}
                    >
                      <FaTimes />
                    </button>
                  )}
                </div>
              ))}
              {files.map((p) => (
                <div className="ws-photo-tile" key={p.id}>
                  <img src={p.url} alt="New meeting upload" />
                  <button
                    type="button"
                    className="ws-remove-photo"
                    aria-label={"Remove photo " + p.file.name}
                    disabled={busy}
                    onClick={() => {
                      setFiles((current) => current.filter((x) => x.id !== p.id));
                      URL.revokeObjectURL(p.url);
                    }}
                  >
                    <FaTimes />
                  </button>
                </div>
              ))}
            </div>
          </section>
          <label>
            Remarks <small>Optional</small>
            <textarea
              rows={3}
              maxLength={4000}
              value={draft.remarks}
              disabled={busy}
              placeholder="Key takeaways, action items or follow-up notes..."
              onChange={(e) => update("remarks", e.target.value)}
            />
          </label>
        </div>
        <footer className="ws-modal-footer">
          <span>Required: date, team, topic, presenter and attendees.</span>
          <button type="button" className="ws-button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="ws-button" type="submit" disabled={busy}>
            {busy ? "Saving meeting..." : item ? "Save changes" : "Add meeting"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
export default function Workshop() {
  const dark = useTheme()?.darkMode,
    [options, setOptions] = useState(null),
    [filters, setFilters] = useState(emptyFilters),
    [applied, setApplied] = useState(emptyFilters),
    [limit, setLimit] = useState(5),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0),
    [data, setData] = useState({ items: [], total: 0, total_pages: 1, stats: {} }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [form, setForm] = useState(null),
    [view, setView] = useState(null),
    [deleting, setDeleting] = useState(null),
    [deleteBusy, setDeleteBusy] = useState(false),
    [deleteError, setDeleteError] = useState(""),
    [exporting, setExporting] = useState(false),
    [progress, setProgress] = useState(""),
    [includePhotos, setIncludePhotos] = useState(true);
  const alive = useRef(true),
    exportController = useRef(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      exportController.current?.abort();
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    workshopOptions(c.signal)
      .then(setOptions)
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, []);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    workshopList({ ...applied, page, limit }, c.signal)
      .then((result) => {
        if (!c.signal.aborted) {
          setData(result);
          if (result.page !== page) setPage(result.page);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [applied, page, limit, refresh]);
  const apply = useCallback(
    (e) => {
      e?.preventDefault();
      if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) {
        setError("Start date must not be after end date.");
        return;
      }
      setPage(1);
      setApplied({ ...filters });
    },
    [filters]
  );
  const update = (key, value) =>
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === "position_id" ? { presenter_id: "", attendee_id: "" } : {}),
    }));
  const filterUsers =
    options?.users.filter(
      (u) => !filters.position_id || String(u.position_id) === filters.position_id
    ) || [];
  async function remove() {
    setDeleteError("");
    setDeleteBusy(true);
    try {
      await workshopDelete(deleting.id);
      setDeleting(null);
      setNotice("Meeting removed.");
      setRefresh((v) => v + 1);
    } catch (e) {
      setDeleteError(message(e));
    } finally {
      setDeleteBusy(false);
    }
  }
  async function exportExcel() {
    setExporting(true);
    setProgress("Preparing all filtered meetings...");
    setError("");
    const c = new AbortController();
    exportController.current = c;
    try {
      const rows = await workshopExport(applied, c.signal);
      if (!rows.items.length) {
        setNotice("No meetings match these filters.");
        return;
      }
      const labels = {
        ...applied,
        position_id:
          options.positions.find((p) => String(p.id) === applied.position_id)?.position_name || "",
        presenter_id: options.users.find((u) => String(u.id) === applied.presenter_id)?.name || "",
        attendee_id: options.users.find((u) => String(u.id) === applied.attendee_id)?.name || "",
      };
      const missing = await downloadWorkshopWorkbook(
        rows.items,
        labels,
        includePhotos,
        (n, total) => {
          if (alive.current) setProgress(`Preparing photos ${n}/${total}...`);
        },
        c.signal
      );
      if (alive.current)
        setNotice(
          missing
            ? `Excel downloaded. ${missing} unavailable photos are marked in the Photos column.`
            : "Excel downloaded with all filtered meeting details."
        );
    } catch (e) {
      if (alive.current && !c.signal.aborted) setError(message(e));
    } finally {
      if (alive.current) {
        setExporting(false);
        setProgress("");
      }
    }
  }
  const caps = options?.permissions || {},
    stats = data.stats || {};
  return (
    <main className={"workshop-page" + (dark ? " ws-dark" : "")}>
      <header className="ws-hero">
        <div className="ws-hero-icon">
          <FaChalkboardTeacher />
        </div>
        <div>
          <small>PEOPLE & WORKPLACE</small>
          <h1>Workshop</h1>
          <p>Weekly conversations. Shared learning. Stronger teams.</p>
        </div>
        <button
          type="button"
          className="ws-button"
          disabled={!caps.create || !options}
          onClick={() => {
            setNotice("");
            setForm({});
          }}
        >
          <FaPlus /> Add meeting
        </button>
      </header>
      <div className="ws-stats">
        {[
          [FaCalendarAlt, "Meetings", stats.total],
          [FaUsers, "Teams", stats.teams],
          [FaChalkboardTeacher, "Presenters", stats.presenters],
          [FaCamera, "Meeting photos", stats.photos],
        ].map(([Icon, label, value]) => (
          <div key={label}>
            <span>
              <Icon />
            </span>
            <div>
              <small>{label}</small>
              <strong>{value || 0}</strong>
            </div>
          </div>
        ))}
      </div>
      {error && (
        <div className="ws-alert" role="alert">
          {error}
          <button type="button" aria-label="Dismiss error" onClick={() => setError("")}>
            <FaTimes />
          </button>
        </div>
      )}
      {notice && (
        <div className="ws-notice" role="status">
          <FaCheckCircle />
          {notice}
          <button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>
            <FaTimes />
          </button>
        </div>
      )}
      <section className="ws-card">
        <form className="ws-filters" onSubmit={apply}>
          <label className="ws-search">
            Search topics / remarks
            <div>
              <FaSearch />
              <input
                type="search"
                maxLength={200}
                placeholder="Search workshop meetings..."
                value={filters.search}
                onChange={(e) => update("search", e.target.value)}
              />
            </div>
          </label>
          <label>
            Team
            <select
              value={filters.position_id}
              onChange={(e) => update("position_id", e.target.value)}
            >
              <option value="">All teams</option>
              {options?.positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.position_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Presenter
            <select
              value={filters.presenter_id}
              onChange={(e) => update("presenter_id", e.target.value)}
            >
              <option value="">All presenters</option>
              {filterUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {personLabel(u)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Attendee
            <select
              value={filters.attendee_id}
              onChange={(e) => update("attendee_id", e.target.value)}
            >
              <option value="">All attendees</option>
              {filterUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {personLabel(u)}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => update("start_date", e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => update("end_date", e.target.value)}
            />
          </label>
          <div className="ws-filter-actions">
            <button className="ws-button" type="submit">
              Apply filters
            </button>
            <button
              className="ws-button secondary"
              type="button"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
                setPage(1);
              }}
            >
              Reset
            </button>
          </div>
        </form>
        <div className="ws-table-toolbar">
          <div>
            <h2>Workshop meetings</h2>
            <small>
              {data.total} meeting{data.total === 1 ? "" : "s"} match the applied filters
            </small>
          </div>
          <div>
            <label className="ws-check">
              <input
                type="checkbox"
                checked={includePhotos}
                disabled={exporting}
                onChange={(e) => setIncludePhotos(e.target.checked)}
              />{" "}
              Photos in Excel
            </label>
            <button
              className="ws-button excel"
              disabled={!caps.export || exporting || !data.total || !options}
              onClick={exportExcel}
            >
              <FaFileExcel />
              {exporting ? progress : "Download Excel"}
            </button>
            {exporting && (
              <button
                className="ws-button secondary"
                onClick={() => exportController.current?.abort()}
              >
                Cancel export
              </button>
            )}
            <label className="ws-row-count">
              Rows
              <select
                aria-label="Meetings per page"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 25, 50].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="ws-table-wrap" aria-busy={loading}>
          <table>
            <thead>
              <tr>
                {[
                  "Date",
                  "Day",
                  "Team",
                  "Topic",
                  "Presenter",
                  "Attendees",
                  "Photos",
                  "Remarks",
                  "Actions",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ws-empty" role="status">
                      Loading workshop meetings...
                    </div>
                  </td>
                </tr>
              ) : !data.items.length ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ws-empty">
                      <FaChalkboardTeacher />
                      <h3>No meetings found</h3>
                      <p>Add your first workshop meeting or adjust the filters.</p>
                      {caps.create && (
                        <button className="ws-button" onClick={() => setForm({})}>
                          <FaPlus /> Add meeting
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="ws-date">{workshopDate(item.meeting_date)}</td>
                    <td>
                      <span className="ws-day">{item.day}</span>
                    </td>
                    <td>
                      <span className="ws-team">{item.team_name || "Position removed"}</span>
                    </td>
                    <td>
                      <strong className="ws-topic">{item.topic}</strong>
                      <small>Recorded by {item.created_by_name || "Former user"}</small>
                    </td>
                    <td>{item.presenter_name || "Former user"}</td>
                    <td>
                      <div className="ws-attendee-summary">
                        {item.attendees.slice(0, 2).map((a) => (
                          <span key={a.id}>{a.name}</span>
                        ))}
                        {item.attendees.length > 2 && (
                          <button onClick={() => setView(item)}>
                            +{item.attendees.length - 2} more
                          </button>
                        )}
                      </div>
                      <small>
                        {item.attendees.length} attendee{item.attendees.length === 1 ? "" : "s"}
                      </small>
                    </td>
                    <td>
                      <button
                        className="ws-photo-count"
                        disabled={!item.photos.length}
                        onClick={() => setView(item)}
                      >
                        <FaCamera />
                        {item.photos.length}
                      </button>
                    </td>
                    <td>
                      <span className="ws-remarks" title={item.remarks}>
                        {item.remarks || "-"}
                      </span>
                    </td>
                    <td>
                      <div className="ws-actions">
                        <button
                          className="ws-icon"
                          aria-label={"View meeting " + item.topic}
                          title="View meeting"
                          onClick={() => setView(item)}
                        >
                          <FaEye />
                        </button>
                        {item.can_edit && (
                          <button
                            className="ws-icon"
                            aria-label={"Edit meeting " + item.topic}
                            title="Edit meeting"
                            disabled={!options}
                            onClick={() => setForm(item)}
                          >
                            <FaEdit />
                          </button>
                        )}
                        {item.can_delete && (
                          <button
                            className="ws-icon danger"
                            aria-label={"Delete meeting " + item.topic}
                            title="Delete meeting"
                            onClick={() => {
                              setDeleteError("");
                              setDeleting(item);
                            }}
                          >
                            <FaTrash />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <footer className="ws-pagination">
          <span>
            {data.total
              ? `${(data.page - 1) * data.limit + 1}-${Math.min(data.page * data.limit, data.total)} of ${data.total} meetings`
              : "0 meetings"}
          </span>
          <div>
            <button
              className="ws-button secondary"
              aria-label="Previous page"
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <FaChevronLeft /> Previous
            </button>
            <b>
              Page {data.page || 1} of {data.total_pages || 1}
            </b>
            <button
              className="ws-button secondary"
              aria-label="Next page"
              disabled={loading || page >= data.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <FaChevronRight />
            </button>
          </div>
        </footer>
      </section>
      {form && options && (
        <MeetingForm
          item={form.id ? form : null}
          options={options}
          onClose={() => setForm(null)}
          onSaved={(text) => {
            setForm(null);
            setNotice(text);
            setRefresh((v) => v + 1);
          }}
        />
      )}
      {view && (
        <Modal title={view.topic} onClose={() => setView(null)}>
          <div className="ws-modal-body">
            <div className="ws-detail-grid">
              {[
                ["Date", workshopDate(view.meeting_date)],
                ["Day", view.day],
                ["Team", view.team_name],
                ["Meeting presenter", view.presenter_name],
                ["Recorded by", view.created_by_name],
              ].map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value || "-"}</strong>
                </div>
              ))}
            </div>
            <h3>Meeting attendees ({view.attendees.length})</h3>
            <div className="ws-detail-people">
              {view.attendees.map((a) => (
                <span key={a.id}>
                  <FaUsers />
                  {a.name}
                </span>
              ))}
            </div>
            <h3>Remarks</h3>
            <p className="ws-detail-remarks">{view.remarks || "No remarks added."}</p>
            <h3>Meeting photos ({view.photos.length})</h3>
            <div className="ws-photo-grid">
              {view.photos.map((p) => (
                <div className="ws-photo-tile" key={p.id}>
                  <Photo photo={p} />
                </div>
              ))}
            </div>
            {!view.photos.length && <p>No photos uploaded.</p>}
          </div>
          <footer className="ws-modal-footer">
            <button className="ws-button secondary" onClick={() => setView(null)}>
              Close
            </button>
            {view.can_edit && options && (
              <button
                className="ws-button"
                onClick={() => {
                  setForm(view);
                  setView(null);
                }}
              >
                Edit meeting
              </button>
            )}
          </footer>
        </Modal>
      )}
      {deleting && (
        <Modal
          title="Remove workshop meeting?"
          onClose={() => !deleteBusy && setDeleting(null)}
          busy={deleteBusy}
        >
          <div className="ws-modal-body">
            {deleteError && (
              <div className="ws-alert" role="alert">
                {deleteError}
              </div>
            )}
            <p>
              Remove <strong>{deleting.topic}</strong> on {workshopDate(deleting.meeting_date)} from
              the workshop list?
            </p>
            <small>The record and its private photos are retained for audit purposes.</small>
          </div>
          <footer className="ws-modal-footer">
            <button
              className="ws-button secondary"
              disabled={deleteBusy}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </button>
            <button className="ws-button danger" disabled={deleteBusy} onClick={remove}>
              {deleteBusy ? "Removing..." : "Remove meeting"}
            </button>
          </footer>
        </Modal>
      )}
    </main>
  );
}
