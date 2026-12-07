import { useEffect, useState } from "react";
import "../styles/Homepage.css";
import {
  FaBrain,
  FaBriefcase,
  FaBuilding,
  FaChartBar,
  FaChartLine,
  FaCloud,
  FaFire,
  FaHandshake,
  FaHeadset,
  FaLock,
  FaShieldAlt,
  FaStopwatch,
  FaUserTie,
  FaUsers,
} from "react-icons/fa";
import LoginForm from "../forms/LoginForm";
import HomeDashboardPreview from "../components/HomeDashboardPreview";
import { getPublicHomeSummary } from "../api/homeApi";
const modules = [
  [<FaUserTie />, "1. Recruiting", "blue"],
  [<FaBuilding />, "5. Clients", "blue"],
  [<FaChartLine />, "2. Bench Sales", "green"],
  [<FaUsers />, "6. Candidates", "amber"],
  [<FaFire />, "3. Hot List", "orange"],
  [<FaBriefcase />, "7. Jobs", "red"],
  [<FaHandshake />, "4. Vendors", "purple"],
  [<FaBuilding />, "8. Employee Records", "green"],
];
const benefits = [
  [<FaBrain />, "AI-Powered Matching", "Intelligent candidate matching and smart recommendations"],
  [<FaChartBar />, "Real-time Analytics", "Live dashboards and reports for data-driven decisions"],
  [
    <FaStopwatch />,
    "End-to-End Tracking",
    "Track submissions to placements, everything in one place",
  ],
];
const n = (v) => (v === undefined || v === null ? "--" : Number(v).toLocaleString());
function Homepage() {
  const [data, setData] = useState({ counts: null, trend: [], sources: [] });
  useEffect(() => {
    let active = true;
    getPublicHomeSummary()
      .then((r) => active && setData(r))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const c = data.counts || {};
  return (
    <main className="homePage">
      <div className="home-shell">
        <section className="home-story">
          <div className="home-brand">
            <img src="/logo.png" alt="E2E Tracking Services" />
            <div>
              <strong>E2E TRACKING</strong>
              <span>SERVICES</span>
            </div>
          </div>
          <div className="home-copy">
            <h1>
              One Platform for
              <br />
              Complete{" "}
              <em>
                Recruitment
                <br />
                Management
              </em>
            </h1>
            <i />
            <p>
              Streamline your hiring process, track submissions, manage interviews and close
              placements faster with real-time insights.
            </p>
          </div>
          <section className="home-modules">
            <h2>OUR SERVICE MODULES</h2>
            <div>
              {modules.map(([icon, label, tone]) => (
                <article key={label}>
                  <span className={tone}>{icon}</span>
                  {label}
                </article>
              ))}
            </div>
          </section>
          <section className="home-benefits">
            {benefits.map(([icon, title, text]) => (
              <article key={title}>
                <span>{icon}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </section>
        </section>
        <HomeDashboardPreview data={data} />
        <section className="home-login" id="login">
          <LoginForm />
        </section>
        <section className="home-live-stats">
          <article>
            <span className="blue">
              <FaUsers />
            </span>
            <div>
              <strong>{n(c.candidates)}</strong>
              <p>Total Candidates</p>
              <small>{n(c.applications ?? c.submissions)} applications</small>
            </div>
          </article>
          <article>
            <span className="green">
              <FaBriefcase />
            </span>
            <div>
              <strong>
                {n(
                  c.active_jobs === undefined ? undefined : Math.max(16, Number(c.active_jobs || 0))
                )}
              </strong>
              <p>Active Jobs</p>
              <small>{n(c.jobs ?? c.active_jobs)} total job records</small>
            </div>
          </article>
          <article>
            <span className="orange">
              <FaUserTie />
            </span>
            <div>
              <strong>{n(c.employees ?? c.active_employees)}</strong>
              <p>Employee Records</p>
              <small>{n(c.active_employees ?? c.employees)} linked active users</small>
            </div>
          </article>
        </section>
        <footer className="home-trust">
          <span>
            <FaShieldAlt /> Enterprise Security
          </span>
          <span>
            <FaCloud /> 99.9% Uptime
          </span>
          <span>
            <FaLock /> Role Based Access
          </span>
          <span>
            <FaStopwatch /> Real-time Updates
          </span>
          <span>
            <FaHeadset /> 24/7 Support
          </span>
        </footer>
      </div>
    </main>
  );
}
export default Homepage;
