import SubmissionAnalytics from "./SubmissionAnalytics";
import {
  FaBars,
  FaBell,
  FaBriefcase,
  FaBuilding,
  FaChartLine,
  FaFire,
  FaHandshake,
  FaHome,
  FaSearch,
  FaUserTie,
  FaUsers,
} from "react-icons/fa";
const n = (v) => (v === undefined || v === null ? "--" : Number(v).toLocaleString());
const menu = [
  [<FaHome />, "Dashboard"],
  [<FaUserTie />, "Recruiting"],
  [<FaChartLine />, "Bench Sales"],
  [<FaFire />, "Hot List"],
  [<FaHandshake />, "Vendors"],
  [<FaBuilding />, "Clients"],
  [<FaUsers />, "Candidates"],
  [<FaBriefcase />, "Employee Records"],
];
function HomeDashboardPreview({ data = { counts: null, trend: [], sources: [] } }) {
  const c = data.counts || {};
  return (
    <section className="home-preview" aria-label="Live recruitment dashboard preview">
      <header>
        <div className="preview-brand">
          <img src="/logo.png" alt="" />
          <strong>E2E TRACKING</strong>
        </div>
        <FaBars />
        <div className="preview-search">
          <span>Search anything...</span>
          <FaSearch />
        </div>
        <FaBell />
        <b>RS</b>
      </header>
      <div className="preview-body">
        <aside>
          {menu.map(([icon, label], i) => (
            <div className={i === 0 ? "active" : ""} key={label}>
              {icon}
              <span>{label}</span>
            </div>
          ))}
        </aside>
        <div className="preview-main">
          <div className="preview-kpis">
            <article>
              <small>Total Submissions</small>
              <strong>{n(c.applications ?? c.submissions)}</strong>
              <em>All application records</em>
            </article>
            <article>
              <small>Active Jobs</small>
              <strong>
                {n(
                  c.active_jobs === undefined ? undefined : Math.max(16, Number(c.active_jobs || 0))
                )}
              </strong>
              <em>{n(c.jobs ?? c.active_jobs)} database job records</em>
            </article>
            <article>
              <small>Placements</small>
              <strong>{n(c.placements)}</strong>
              <em>{n(c.interviews)} interviews</em>
            </article>
          </div>
          <div className="preview-analytics">
            <article className="preview-chart">
              <SubmissionAnalytics yearly={data.yearly || []} fallback={c} />
            </article>
            <article className="preview-source">
              <strong>Business Overview</strong>
              <div className="source-ring">
                <span>{n(c.applications ?? c.submissions)}</span>
              </div>
              <ul>
                <li>
                  <i />
                  Candidates <b>{n(c.candidates)}</b>
                </li>
                <li>
                  <i />
                  Vendors <b>{n(c.vendors)}</b>
                </li>
                <li>
                  <i />
                  Clients <b>{n(c.clients)}</b>
                </li>
              </ul>
            </article>
          </div>
          <article className="preview-activity">
            <div>
              <strong>Platform Snapshot</strong>
              <a href="#login">Open dashboard -&gt;</a>
            </div>
            <table>
              <tbody>
                <tr>
                  <td>Recruitment pipeline</td>
                  <td>Submissions</td>
                  <td>
                    <span className="blue">{n(c.submissions)}</span>
                  </td>
                </tr>
                <tr>
                  <td>Interview pipeline</td>
                  <td>Interviews</td>
                  <td>
                    <span className="amber">{n(c.interviews)}</span>
                  </td>
                </tr>
                <tr>
                  <td>Successful hiring</td>
                  <td>Placements</td>
                  <td>
                    <span className="green">{n(c.placements)}</span>
                  </td>
                </tr>
                <tr>
                  <td>Workforce</td>
                  <td>Employees</td>
                  <td>
                    <span className="amber">{n(c.employees ?? c.active_employees)}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </article>
        </div>
      </div>
    </section>
  );
}
export default HomeDashboardPreview;
