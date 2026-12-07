import AttendanceCorrectionModal from "./AttendanceCorrectionModal";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaEye,
  FaPen,
  FaTrashAlt,
  FaCheck,
  FaTimes,
  FaPlus,
  FaFileExcel,
  FaFolderOpen,
  FaUserPlus,
  FaClipboardList,
  FaChartBar,
  FaClock,
  FaUsers,
} from "react-icons/fa";
import { usePermissions } from "../../auth/PermissionContext";
import { useTheme } from "../../auth/ThemeContext";
import EmployeeRowActions from "../../components/EmployeeRowActions";
import TeamflowModal from "./TeamflowModal";
import TeamflowFiles from "./TeamflowFiles";
import EmbeddedDiscussion from "../../components/Discussion/EmbeddedDiscussion";
import { teamflowApi, teamflowMessage } from "./api";
import { TEAMFLOW_CONFIG, freshTeamflowRow, exportTeamflowExcel } from "./config";
import ProjectIdentity from "./ProjectIdentity";
import WorkspaceCollections from "./WorkspaceCollections";
import IssueDetails from "./IssueDetails";
import "./workspace-collections.css";
import "./teamflow.css";
import "./workplace.css";

const emptyFilters = { search: "", from: "", to: "", project_id: "", status: "" };
export default function TeamflowPage({ section, candidateId, projectId }) {
  const config = TEAMFLOW_CONFIG[section],
    navigate = useNavigate(),
    { user } = usePermissions(),
    theme = useTheme();
  const [layout, setLayout] = useState("visual"),
    [correction, setCorrection] = useState(null);
  const [filters, setFilters] = useState(emptyFilters),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [limit, setLimit] = useState(10),
    [version, setVersion] = useState(0);
  const [result, setResult] = useState({ data: [], total: 0, total_pages: 1, permissions: {} }),
    [options, setOptions] = useState({ users: [], projects: [] }),
    [loading, setLoading] = useState(true),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(null),
    [attachment, setAttachment] = useState(null),
    [detail, setDetail] = useState(null),
    [archive, setArchive] = useState(null),
    [assign, setAssign] = useState(null),
    [selectedUsers, setSelectedUsers] = useState([]);
  useEffect(() => {
    setLayout("visual");
    setFilters(emptyFilters);
    setSearch("");
    setPage(1);
    setEditor(null);
    setDetail(null);
    setError("");
    setResult({ data: [], total: 0, total_pages: 1, permissions: {} });
  }, [section]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(filters.search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search]);
  const query = {
    ...filters,
    search,
    page,
    limit,
    ...(candidateId ? { candidate_id: candidateId } : {}),
    ...(projectId ? { project_id: projectId } : {}),
  };
  const queryKey = JSON.stringify(query);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = JSON.parse(queryKey);
    Promise.all([
      teamflowApi.list(section, params, controller.signal),
      teamflowApi.options(config.resource, controller.signal),
    ])
      .then(([rows, choices]) => {
        if (active) {
          setResult(rows);
          setOptions(choices.data);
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
  }, [section, config.resource, queryKey, version]);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const filter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const view = async (row) => {
    if (section === "issues") {
      navigate("/dashboard/teamflow/issues/" + row.id, { state: { projectId: projectId || null } });
      return;
    }
    if (section === "projects") {
      navigate(`/dashboard/teamflow/projects/${row.id}`);
      return;
    }
    if (section === "candidates") {
      navigate(`/dashboard/teamflow/candidates/${row.id}/profile`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      setDetail((await teamflowApi.detail(section, row.id)).data);
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const openEditor = (row) => {
    setAttachment(null);
    setError("");
    setEditor(
      row
        ? { ...row }
        : {
            ...freshTeamflowRow(user),
            ...(section === "issues" ? { status: "Open", project: projectId || "" } : {}),
            ...(result.scope === "ALL" ? { user_id: "", assignee_user_id: "" } : {}),
          }
    );
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await teamflowApi.save(section, editor.id, editor, attachment);
      setEditor(null);
      setMessage(response.message || "Saved.");
      refresh();
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const mutate = async (action) => {
    setBusy(true);
    setError("");
    try {
      const response = await action();
      setMessage(response.message || "Updated.");
      setArchive(null);
      setAssign(null);
      refresh();
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const exportReport = async () => {
    setBusy(true);
    setError("");
    try {
      const full = await teamflowApi.list(section + "/export", {
        ...filters,
        search,
        ...(candidateId ? { candidate_id: candidateId } : {}),
        ...(projectId ? { project_id: projectId } : {}),
      });
      if (full.total > full.data.length)
        throw Error("This export exceeds 10,000 rows. Narrow the date filters and export again.");
      await exportTeamflowExcel(config, full.data);
      setMessage(`${full.total} records exported.`);
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const caps = result.permissions || {},
    all = result.scope === "ALL",
    fields = config.fields.filter(([key]) => all || !["user_id", "assignee_user_id"].includes(key));
  const selectChoices = (type) =>
    type === "projects"
      ? options.projects.map((row) => [row.id, row.name])
      : type === "users"
        ? options.users.map((row) => [row.user_id, row.name || row.username])
        : type === "entryType"
          ? [
              ["project", "Project"],
              ["leave", "Leave"],
              ["training", "Training"],
            ]
          : [
              ["Draft", "Draft"],
              ["Pending", "Submit for approval"],
            ];
  const showValue = (value) =>
    value === null || value === undefined || value === "" ? "—" : String(value);
  const detailFiles = detail?.files || [];
  const PageIcon =
    { issues: FaClipboardList, reports: FaChartBar, attendance: FaClock, candidates: FaUsers }[
      section
    ] || FaFolderOpen;
  const rowActions = (row) => [
    ["View", FaEye, () => view(row)],
    ...(caps.edit &&
    section !== "candidates" &&
    (section !== "attendance" || all) &&
    !(section === "timesheets" && !all && !["Draft", "Rejected"].includes(row.status))
      ? [
          [
            section === "attendance" ? "Correct attendance" : "Edit",
            FaPen,
            () => (section === "attendance" ? setCorrection(row) : openEditor(row)),
          ],
        ]
      : []),
    ...(caps.assign && section === "projects"
      ? [
          [
            "Assign members",
            FaUserPlus,
            () => {
              setAssign(row);
              setSelectedUsers([]);
            },
          ],
        ]
      : []),
    ...(section === "timesheets" && row.status === "Pending" && caps.approve
      ? [["Approve", FaCheck, () => mutate(() => teamflowApi.review(row.id, "Approved"))]]
      : []),
    ...(section === "timesheets" && row.status === "Pending" && caps.reject
      ? [["Reject", FaTimes, () => mutate(() => teamflowApi.review(row.id, "Rejected"))]]
      : []),
    ...(caps.delete &&
    row.source_type !== "attendance" &&
    section !== "candidates" &&
    !(section === "timesheets" && !all && !["Draft", "Rejected"].includes(row.status))
      ? [["Archive", FaTrashAlt, () => setArchive(row)]]
      : []),
  ];
  return (
    <main className={"teamflow-page tf-workspace-" + section + (theme?.darkMode ? " tf-dark" : "")}>
      <header className="tf-page-header">
        <div className="tf-title">
          <span>
            <PageIcon />
          </span>
          <div>
            <small>TEAMFLOW WORKSPACE</small>
            <h1>{config.title}</h1>
            <p>{config.description}</p>
          </div>
        </div>
        <div className="tf-header-actions">
          {caps.export && (
            <button
              type="button"
              className="tf-secondary"
              disabled={busy || loading}
              onClick={exportReport}
            >
              <FaFileExcel /> Excel report
            </button>
          )}
          {caps.create && (section !== "attendance" || all) && (
            <button type="button" disabled={busy} onClick={() => openEditor(null)}>
              <FaPlus />
              {section === "candidates" ? "Link Candidate Login" : `Add ${config.singular}`}
            </button>
          )}
        </div>
      </header>
      <div className="tf-summary">
        <article>
          <small>Matching records</small>
          <strong>{result.total}</strong>
        </article>
        <article>
          <small>Access scope</small>
          <strong>{all ? "All candidates" : "My data only"}</strong>
        </article>
        <article>
          <small>Workspace</small>
          <strong>{config.title}</strong>
          <span>Keep your team’s work organized</span>
        </article>
      </div>
      {message && (
        <p className="tf-success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="tf-error" role="alert">
          {error}
        </p>
      )}
      <section className="tf-list-card">
        <div className="tf-filters">
          <label className="tf-search">
            Search
            <input
              type="search"
              value={filters.search}
              onChange={(e) => filter("search", e.target.value)}
              placeholder={`Search ${config.title.toLowerCase()}…`}
            />
          </label>
          {["issues", "timesheets", "attendance"].includes(section) && (
            <label>
              Project
              <select
                value={filters.project_id}
                onChange={(e) => filter("project_id", e.target.value)}
              >
                <option value="">All assigned projects</option>
                {options.projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            From
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => filter("from", e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => filter("to", e.target.value)}
            />
          </label>
          {section === "timesheets" && (
            <label>
              Status
              <select value={filters.status} onChange={(e) => filter("status", e.target.value)}>
                <option value="">All statuses</option>
                {["Draft", "Pending", "Approved", "Rejected"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          )}
          <button
            className="tf-secondary"
            type="button"
            onClick={() => {
              setFilters(emptyFilters);
              setPage(1);
            }}
          >
            Clear
          </button>
        </div>
        {["projects", "issues"].includes(section) && (
          <>
            <div className="tf-collection-toolbar">
              <div>
                <h2>{section === "projects" ? "Your project workspaces" : "Issue workspace"}</h2>
                <p>
                  {section === "projects"
                    ? "A clear view of your teams, ideas and shared work."
                    : "Move from the big picture to the details that matter."}
                </p>
              </div>
              <div className="tf-view-toggle" aria-label="Workspace view">
                <button
                  type="button"
                  aria-pressed={layout === "visual"}
                  onClick={() => setLayout("visual")}
                >
                  {section === "projects" ? "Cards" : "Board"}
                </button>
                <button
                  type="button"
                  aria-pressed={layout === "table"}
                  onClick={() => setLayout("table")}
                >
                  List
                </button>
              </div>
            </div>
            {layout === "visual" && (
              <WorkspaceCollections
                section={section}
                rows={result.data}
                loading={loading}
                projects={options.projects}
                onView={view}
                actions={rowActions}
              />
            )}
          </>
        )}
        {(!["projects", "issues"].includes(section) || layout === "table") && (
          <div
            className="tf-table-scroll"
            tabIndex={0}
            role="region"
            aria-label={`${config.title} list`}
          >
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {config.columns.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={config.columns.length + 2}>
                      Loading {config.title.toLowerCase()}…
                    </td>
                  </tr>
                ) : result.data.length ? (
                  result.data.map((row, index) => (
                    <tr key={row.id}>
                      <td>{(result.page - 1) * limit + index + 1}</td>
                      {config.columns.map(([key]) => (
                        <td key={key}>
                          {["status", "account_status"].includes(key) ? (
                            <span className={"tf-status " + String(row[key]).toLowerCase()}>
                              {showValue(row[key])}
                            </span>
                          ) : (section === "projects" && key === "name") ||
                            key === "project_name" ? (
                            <ProjectIdentity
                              project={
                                options.projects.find(
                                  (p) => String(p.id) === String(row.project_id || row.project)
                                ) || row
                              }
                              name={row[key]}
                              compact
                            />
                          ) : (
                            <span
                              className={
                                ["reportText", "summary"].includes(key) ? "tf-text-preview" : ""
                              }
                            >
                              {showValue(
                                key === "candidate_id" && row[key]
                                  ? "TF-C-" + String(row[key]).padStart(4, "0")
                                  : row[key]
                              )}
                            </span>
                          )}
                        </td>
                      ))}
                      <td>
                        <EmployeeRowActions
                          employee={{
                            legal_name:
                              row.legal_name || row.name || row.task_name || "record " + row.id,
                          }}
                          actions={rowActions(row)}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={config.columns.length + 2}>
                      No matching records. Try another filter or ask your administrator for a
                      project assignment.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <footer className="tf-pagination">
          <label>
            Rows
            <select
              aria-label="Rows per page"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              {[5, 10, 25, 50, 100].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <span>
            {result.total} records · Page {result.page || 1} of {result.total_pages || 1}
          </span>
          <div>
            <button
              className="tf-secondary"
              disabled={loading || page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <button
              className="tf-secondary"
              disabled={loading || page >= (result.total_pages || 1)}
              onClick={() => setPage((value) => value + 1)}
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
          onSaved={refresh}
        />
      )}
      {editor && (
        <TeamflowModal
          title={`${editor.id ? "Edit" : "Add"} ${config.singular}`}
          onClose={() => setEditor(null)}
          busy={busy}
        >
          <form onSubmit={save}>
            {editor.source_type === "attendance" && (
              <p className="tf-muted">
                Hours start from recorded work. Explain adjustments before submitting this entry.
              </p>
            )}
            {error && (
              <p className="tf-error" role="alert">
                {error}
              </p>
            )}
            {section === "candidates" && (
              <p className="tf-muted">
                Select a shared E2E login with the Candidate role. Existing employee profiles are
                kept separate.
              </p>
            )}
            <div className="tf-form-grid">
              {fields.map(([key, label, type = "text", required = false]) => (
                <label key={key} className={type === "textarea" ? "tf-wide" : ""}>
                  {label}
                  {required ? " *" : ""}
                  {["projects", "users", "entryType", "timesheetStatus"].includes(type) ? (
                    <select
                      required={required}
                      value={editor[key] ?? ""}
                      onChange={(e) => setEditor({ ...editor, [key]: e.target.value })}
                    >
                      <option value="">Select…</option>
                      {selectChoices(type).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                      {editor[key] &&
                        !selectChoices(type).some(([id]) => String(id) === String(editor[key])) && (
                          <option value={editor[key]}>{editor[key]}</option>
                        )}
                    </select>
                  ) : type === "textarea" ? (
                    <textarea
                      required={required}
                      rows={4}
                      maxLength={16000}
                      value={editor[key] ?? ""}
                      onChange={(e) => setEditor({ ...editor, [key]: e.target.value })}
                    />
                  ) : (
                    <input
                      required={required}
                      type={type === "hours" ? "number" : type}
                      step={type === "hours" ? ".25" : undefined}
                      min={type === "hours" ? 0 : key === "week_no" ? 1 : undefined}
                      max={type === "hours" ? 24 : key === "week_no" ? 53 : undefined}
                      maxLength={1000}
                      value={
                        type === "datetime-local"
                          ? (editor[key] || "").replace(" ", "T")
                          : (editor[key] ?? "")
                      }
                      onChange={(e) => setEditor({ ...editor, [key]: e.target.value })}
                    />
                  )}
                </label>
              ))}
            </div>
            {editor.source_type === "attendance" && (
              <label>
                Adjustment reason
                <input
                  value={editor.adjustment_reason || ""}
                  onChange={(e) => setEditor({ ...editor, adjustment_reason: e.target.value })}
                  maxLength={1000}
                />
              </label>
            )}
            {caps.upload && ["projects", "issues", "reports", "attendance"].includes(section) && (
              <label className="tf-file-field">
                Supporting file (up to 15 MB)
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt,.csv,.xlsx"
                  onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                />
              </label>
            )}
            <footer className="tf-modal-footer">
              <button
                type="button"
                className="tf-secondary"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                Cancel
              </button>
              <button disabled={busy}>{busy ? "Saving…" : "Save record"}</button>
            </footer>
          </form>
        </TeamflowModal>
      )}
      {detail && (
        <TeamflowModal
          title={
            section === "issues"
              ? "Issue #" + detail.id
              : detail.name || detail.summary || config.singular + " details"
          }
          onClose={() => setDetail(null)}
        >
          {section === "issues" ? (
            <IssueDetails
              issue={detail}
              projects={options.projects}
              users={options.users}
              canEdit={caps.edit}
              canReplace={Boolean(caps.edit && caps.upload)}
              onEdit={() => {
                openEditor(detail);
                setDetail(null);
              }}
              onReload={async () => setDetail((await teamflowApi.detail(section, detail.id)).data)}
            />
          ) : (
            <>
              <dl className="tf-detail-grid">
                {Array.from(
                  new Map([
                    ...config.columns,
                    ...config.fields.map(([key, label]) => [key, label]),
                  ]).entries()
                ).map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{showValue(detail[key])}</dd>
                  </div>
                ))}
              </dl>
              {detail.worklogs?.length > 0 && (
                <section>
                  <h3>Daily work entries</h3>
                  {detail.worklogs.map((log, index) => (
                    <article className="tf-related" key={index}>
                      <strong>
                        {log.work_date} · {(Number(log.duration_seconds) / 3600).toFixed(2)} h ·{" "}
                        {log.progress_percent}%
                      </strong>
                      <p>
                        {log.module_name}: {log.worked_on}
                      </p>
                      {log.blockers && <p>Next / blockers: {log.blockers}</p>}
                    </article>
                  ))}
                </section>
              )}
              {section === "issues" && (
                <EmbeddedDiscussion
                  type="teamflow_task"
                  recordId={detail.id}
                  title={detail.summary}
                  url={`/dashboard/teamflow/projects/${detail.project}`}
                />
              )}
              <h3>Attachments</h3>
              <TeamflowFiles
                files={detailFiles}
                canReplace={Boolean(caps.edit && caps.upload)}
                onChange={async () =>
                  setDetail((await teamflowApi.detail(section, detail.id)).data)
                }
              />
              {detail.issues && (
                <section>
                  <h3>Related issues</h3>
                  {detail.issues.length ? (
                    detail.issues.map((issue) => (
                      <article className="tf-related" key={issue.id}>
                        <strong>
                          #{issue.id} · {issue.summary}
                        </strong>
                        <span>{issue.status}</span>
                      </article>
                    ))
                  ) : (
                    <p className="tf-muted">No issues visible in your permission scope.</p>
                  )}
                </section>
              )}
              {detail.teams?.length > 0 && (
                <section>
                  <h3>Project teams</h3>
                  {detail.teams.map((team) => (
                    <article className="tf-related" key={team.id}>
                      <strong>{team.team_name}</strong>
                      <p>{team.description}</p>
                    </article>
                  ))}
                </section>
              )}
              {detail.tasks?.length > 0 && (
                <section>
                  <h3>Task breakdown</h3>
                  {detail.tasks.map((task) => (
                    <article className="tf-related" key={task.id}>
                      <strong>{task.subtask_name}</strong>
                      <span>
                        {task.status} · {task.percentage}%
                      </span>
                    </article>
                  ))}
                </section>
              )}
            </>
          )}
        </TeamflowModal>
      )}
      {archive && (
        <TeamflowModal title="Archive record?" onClose={() => setArchive(null)} busy={busy}>
          <p>
            The record will be hidden from active lists. Imported history is retained in the
            database.
          </p>
          <footer className="tf-modal-footer">
            <button className="tf-secondary" disabled={busy} onClick={() => setArchive(null)}>
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={() => mutate(() => teamflowApi.archive(section, archive.id))}
            >
              {busy ? "Archiving…" : "Archive record"}
            </button>
          </footer>
        </TeamflowModal>
      )}
      {assign && (
        <TeamflowModal
          title={`Add members to ${assign.name}`}
          onClose={() => setAssign(null)}
          busy={busy}
        >
          <p className="tf-muted">
            Selected candidates gain access to this project. Existing assignments remain.
          </p>
          <div className="tf-member-list">
            {options.users.map((member) => (
              <label key={member.user_id}>
                <input
                  type="checkbox"
                  checked={selectedUsers.includes(Number(member.user_id))}
                  onChange={(e) =>
                    setSelectedUsers((current) =>
                      e.target.checked
                        ? [...current, Number(member.user_id)]
                        : current.filter((id) => id !== Number(member.user_id))
                    )
                  }
                />
                <span>
                  {member.name}
                  <small>{member.username}</small>
                </span>
              </label>
            ))}
          </div>
          <footer className="tf-modal-footer">
            <button className="tf-secondary" onClick={() => setAssign(null)}>
              Cancel
            </button>
            <button
              disabled={busy || !selectedUsers.length}
              onClick={() => mutate(() => teamflowApi.assign(assign.id, selectedUsers))}
            >
              Assign members
            </button>
          </footer>
        </TeamflowModal>
      )}
    </main>
  );
}
