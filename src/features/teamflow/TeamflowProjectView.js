import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft, FaUsers } from "react-icons/fa";
import { usePermissions } from "../../auth/PermissionContext";
import { useTheme } from "../../auth/ThemeContext";
import EmbeddedDiscussion from "../../components/Discussion/EmbeddedDiscussion";
import TeamflowPage from "./TeamflowPage";
import TeamflowModal from "./TeamflowModal";
import TeamflowFiles from "./TeamflowFiles";
import { teamflowApi, teamflowMessage } from "./api";
import ProjectIdentity from "./ProjectIdentity";
import "./teamflow.css";
import "./workspace-collections.css";
export default function TeamflowProjectView() {
  const { projectId } = useParams(),
    navigate = useNavigate(),
    { can } = usePermissions(),
    theme = useTheme(),
    [project, setProject] = useState(null),
    [error, setError] = useState(""),
    [assign, setAssign] = useState(false),
    [users, setUsers] = useState([]),
    [selected, setSelected] = useState([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [tab, setTab] = useState("overview");
  useEffect(() => {
    let active = true;
    setProject(null);
    setTab("overview");
    Promise.all([
      teamflowApi.detail("projects", projectId),
      teamflowApi.options("teamflow_projects").catch(() => ({ data: { users: [] } })),
    ])
      .then(([r, o]) => {
        if (active) {
          setProject(r.data);
          setUsers(o.data.users || []);
        }
      })
      .catch((e) => active && setError(teamflowMessage(e)));
    return () => {
      active = false;
    };
  }, [projectId]);
  const open = async () => {
    setError("");
    setSelected([]);
    try {
      const r = await teamflowApi.options("teamflow_projects");
      setUsers(r.data.users);
      setAssign(true);
    } catch (e) {
      setError(teamflowMessage(e));
    }
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await teamflowApi.assign(projectId, selected);
      setAssign(false);
      setMessage("Project members assigned and notified.");
      window.dispatchEvent(new Event("e2e-notifications-changed"));
    } catch (err) {
      setError(teamflowMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className={"teamflow-page tf-project-view" + (theme?.darkMode ? " tf-dark" : "")}>
      <header className="tf-page-header">
        <div>
          <button
            type="button"
            className="tf-secondary"
            onClick={() => navigate("/dashboard/teamflow/projects")}
          >
            <FaArrowLeft />
            Projects
          </button>
          <h1 style={{ marginTop: 14 }}>
            <ProjectIdentity project={project || {}} name={project?.name || "Project"} />
          </h1>
          <p>{project?.description}</p>
        </div>
        {can("teamflow_projects", "assign") && (
          <button type="button" onClick={open}>
            <FaUsers />
            Assign candidates
          </button>
        )}
      </header>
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
      {!project && !error && <p role="status">Loading project workspace…</p>}
      {project && (
        <>
          <nav className="tf-project-navigation" aria-label="Project sections">
            {[
              ["overview", "Overview"],
              ["issues", "Issues"],
              ["files", "Files"],
              ["discussion", "Discussion"],
            ]
              .filter(([key]) => key !== "issues" || can("teamflow_issues", "view"))
              .map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
          </nav>
          {tab === "overview" && (
            <div className="tf-project-overview">
              <section>
                <span className="tf-detail-eyebrow">PROJECT OVERVIEW</span>
                <h2>About this workspace</h2>
                <p>
                  {project.description ||
                    "No project description yet. Use this workspace to coordinate issues, share documents and keep your team connected."}
                </p>
                <dl className="tf-project-facts">
                  {[
                    ["Project key", project.projectKey || "Not provided"],
                    ["Type", project.type || "Project"],
                    [
                      "Project lead",
                      project.lead_name ||
                        users.find((u) => String(u.user_id) === String(project.lead_user_id))
                          ?.name ||
                        (project.lead_user_id ? "Assigned" : "Not assigned"),
                    ],
                    ["Created", project.created_at?.slice(0, 10) || "Not recorded"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {/^https?:\/\//i.test(project.projectURL || "") && (
                  <p>
                    <a href={project.projectURL} target="_blank" rel="noopener noreferrer">
                      Visit project website ↗
                    </a>
                  </p>
                )}
              </section>
              <section>
                <span className="tf-detail-eyebrow">TEAM & DELIVERY</span>
                <h2>Work at a glance</h2>
                <dl className="tf-project-facts">
                  <div>
                    <dt>Visible issues</dt>
                    <dd>{project.issues?.length || 0}</dd>
                  </div>
                  <div>
                    <dt>Shared files</dt>
                    <dd>{project.files?.length || 0}</dd>
                  </div>
                  <div>
                    <dt>Project teams</dt>
                    <dd>{project.teams?.length || 0}</dd>
                  </div>
                </dl>
                {project.teams?.map((team) => (
                  <p key={team.id}>
                    <b>{team.team_name}</b>
                    <br />
                    {team.description}
                  </p>
                ))}
                {project.tasks?.length > 0 && (
                  <>
                    <h3>Task progress</h3>
                    {project.tasks.map((task) => (
                      <div className="tf-project-task" key={task.id}>
                        <span>{task.subtask_name}</span>
                        <progress
                          max="100"
                          value={Math.min(100, Math.max(0, Number(task.percentage) || 0))}
                          aria-label={`${task.subtask_name} progress`}
                        />
                        <span>{task.percentage || 0}%</span>
                      </div>
                    ))}
                  </>
                )}
              </section>
            </div>
          )}
          {["overview", "discussion"].includes(tab) && (
            <EmbeddedDiscussion
              type="teamflow_project"
              recordId={project.id}
              title={project.name + " · Project discussion"}
              url={"/dashboard/teamflow/projects/" + project.id}
            />
          )}{" "}
          {tab === "files" && (
            <section>
              <h2>Project files & documents</h2>
              <p className="tf-muted">
                Logos, shared materials and supporting files for this workspace.
              </p>
              <TeamflowFiles
                files={project.files || []}
                canReplace={can("teamflow_projects", "edit") && can("teamflow_projects", "upload")}
                onChange={async () =>
                  setProject((await teamflowApi.detail("projects", projectId)).data)
                }
              />
            </section>
          )}
          {tab === "issues" && can("teamflow_issues", "view") && (
            <section>
              <TeamflowPage section="issues" projectId={Number(projectId)} />
            </section>
          )}
        </>
      )}

      {assign && (
        <TeamflowModal
          title="Assign project candidates"
          busy={busy}
          onClose={() => setAssign(false)}
        >
          <form onSubmit={save}>
            {error && (
              <p role="alert" className="tf-error">
                {error}
              </p>
            )}
            <p>Assigned candidates can access this project and join its discussion.</p>
            <div className="tf-member-list">
              {users.map((u) => (
                <label key={u.user_id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(Number(u.user_id))}
                    onChange={(e) =>
                      setSelected((current) =>
                        e.target.checked
                          ? [...current, Number(u.user_id)]
                          : current.filter((id) => id !== Number(u.user_id))
                      )
                    }
                  />
                  <span>
                    {u.name}
                    <small>{u.username}</small>
                  </span>
                </label>
              ))}
            </div>
            <footer className="tf-modal-footer">
              <button type="button" className="tf-secondary" onClick={() => setAssign(false)}>
                Cancel
              </button>
              <button disabled={busy || !selected.length}>Assign & notify</button>
            </footer>
          </form>
        </TeamflowModal>
      )}
    </main>
  );
}
