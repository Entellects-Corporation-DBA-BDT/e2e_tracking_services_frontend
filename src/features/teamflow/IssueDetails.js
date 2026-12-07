import { FaFlag, FaUser, FaCalendarAlt, FaTag, FaPen } from "react-icons/fa";
import ProjectIdentity from "./ProjectIdentity";
import TeamflowFiles from "./TeamflowFiles";
import EmbeddedDiscussion from "../../components/Discussion/EmbeddedDiscussion";
export default function IssueDetails({
  issue,
  projects = [],
  users = [],
  canEdit,
  canReplace,
  onEdit,
  onReload,
}) {
  return (
    <div className="tf-issue-detail">
      <header>
        <div>
          <span className="tf-detail-eyebrow">
            ISSUE #{issue.id} · {issue.issue_type || "Task"}
          </span>
          <h2>{issue.summary}</h2>
          <ProjectIdentity
            project={
              projects.find((p) => String(p.id) === String(issue.project)) || {
                project_id: issue.project,
              }
            }
            name={
              issue.project_name ||
              projects.find((p) => String(p.id) === String(issue.project))?.name
            }
            compact
          />
        </div>
        {canEdit && (
          <button type="button" onClick={onEdit}>
            <FaPen />
            Edit issue
          </button>
        )}
      </header>
      <div className="tf-issue-detail-layout">
        <div>
          <section className="tf-detail-section">
            <h3>Description</h3>
            <p className="tf-long-copy">
              {issue.description || "No description has been added yet."}
            </p>
          </section>
          <section className="tf-detail-section">
            <h3>Attachments</h3>
            <TeamflowFiles files={issue.files || []} canReplace={canReplace} onChange={onReload} />
          </section>
          <EmbeddedDiscussion
            type="teamflow_task"
            recordId={issue.id}
            title={issue.summary}
            url={`/dashboard/teamflow/issues/${issue.id}`}
          />
        </div>
        <aside>
          <h3>Issue details</h3>
          <dl>
            {[
              [FaTag, "Status", issue.status || "Open"],
              [FaFlag, "Priority", issue.priority || "Normal"],
              [
                FaUser,
                "Assignee",
                issue.user_name ||
                  users.find((u) => String(u.user_id) === String(issue.assignee_user_id))?.name ||
                  (issue.assignee_user_id ? "Assigned" : "Unassigned"),
              ],
              [FaCalendarAlt, "Created", issue.created_at?.slice(0, 10) || "Not recorded"],
              [FaTag, "Sprint", issue.sprint || "Not assigned"],
              [FaTag, "Team", issue.team || "Not assigned"],
              [FaTag, "Labels", issue.labels || "None"],
              [FaTag, "Linked issue", issue.linked_issue || "None"],
            ].map(([Icon, label, value]) => (
              <div key={label}>
                <dt>
                  <Icon />
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </div>
  );
}
