import {
  FaArrowRight,
  FaFolderOpen,
  FaRegCommentDots,
  FaUser,
  FaCalendarAlt,
  FaFlag,
} from "react-icons/fa";
import EmployeeRowActions from "../../components/EmployeeRowActions";
import ProjectIdentity from "./ProjectIdentity";

const stage = (value) => {
  const s = String(value || "")
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  return /done|closed|resolved|completed/.test(s)
    ? "Done"
    : /progress|review|testing|working/.test(s)
      ? "In progress"
      : "To do";
};
export default function WorkspaceCollections({
  section,
  rows,
  loading,
  projects,
  onView,
  actions,
}) {
  if (loading)
    return (
      <div className="tf-collection-skeleton" role="status" aria-label={`Loading ${section}`}>
        {[1, 2, 3].map((i) => (
          <div key={i} />
        ))}
      </div>
    );
  if (!rows.length)
    return (
      <div className="tf-collection-empty">
        <FaFolderOpen />
        <h2>No {section} found</h2>
        <p>
          Try changing your filters or create your first{" "}
          {section === "projects" ? "project" : "issue"}.
        </p>
      </div>
    );
  const menu = (row) => (
    <EmployeeRowActions
      employee={{ legal_name: row.name || row.summary || "record " + row.id }}
      actions={actions(row)}
    />
  );
  if (section === "projects")
    return (
      <div className="tf-project-gallery">
        {rows.map((row, index) => (
          <article
            className="tf-project-card"
            key={row.id}
            style={{ "--entry-delay": `${Math.min(index, 8) * 35}ms` }}
          >
            <div className="tf-project-card-top">
              <ProjectIdentity project={row} />
              {menu(row)}
            </div>
            <p className="tf-project-description">
              {row.description ||
                "Open this workspace to explore tasks, shared files and team conversations."}
            </p>
            <div className="tf-project-card-meta">
              <span>
                <FaUser />
                {row.lead_name || "Lead not assigned"}
              </span>
              <span>
                <FaCalendarAlt />
                {row.created_at?.slice(0, 10) || "Date not recorded"}
              </span>
            </div>
            <footer>
              <span className="tf-project-type">{row.type || "Project workspace"}</span>
              <button
                type="button"
                className="tf-open-project"
                onClick={() => onView(row)}
                aria-label={`Open project ${row.name}`}
              >
                Open project <FaArrowRight />
              </button>
            </footer>
          </article>
        ))}
      </div>
    );
  return (
    <>
      <p className="tf-board-note">
        Status groups show the issues on this page. Use filters and pagination to explore more.
      </p>
      <div className="tf-issue-board">
        {["To do", "In progress", "Done"].map((group) => {
          const items = rows.filter((r) => stage(r.status) === group);
          return (
            <section
              className={"tf-issue-lane lane-" + group.toLowerCase().replaceAll(" ", "-")}
              key={group}
            >
              <header>
                <h2>
                  <i />
                  {group}
                </h2>
                <span>{items.length}</span>
              </header>
              <div>
                {items.map((row, index) => (
                  <article
                    className="tf-issue-card"
                    key={row.id}
                    style={{ "--entry-delay": `${Math.min(index, 8) * 35}ms` }}
                  >
                    <div className="tf-issue-card-top">
                      <span>ISSUE #{row.id}</span>
                      {menu(row)}
                    </div>
                    <button type="button" className="tf-issue-title" onClick={() => onView(row)}>
                      {row.summary}
                    </button>
                    <ProjectIdentity
                      project={
                        projects.find((p) => String(p.id) === String(row.project)) || {
                          project_id: row.project,
                        }
                      }
                      name={row.project_name}
                      compact
                    />
                    <div className="tf-issue-tags">
                      <span
                        className={
                          "tf-priority priority-" + String(row.priority || "normal").toLowerCase()
                        }
                      >
                        <FaFlag />
                        {row.priority || "Normal"}
                      </span>
                      <span>{row.issue_type || "Task"}</span>
                      <span>{row.status || "Open"}</span>
                    </div>
                    <footer>
                      <span className="tf-assignee">
                        <i>{(row.user_name || "?").slice(0, 1).toUpperCase()}</i>
                        {row.user_name || "Unassigned"}
                      </span>
                      <button
                        type="button"
                        className="tf-issue-open"
                        aria-label={`View issue ${row.id}`}
                        onClick={() => onView(row)}
                      >
                        <FaRegCommentDots />
                        Details
                      </button>
                    </footer>
                  </article>
                ))}
                {!items.length && <p className="tf-lane-empty">No issues in this group</p>}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
