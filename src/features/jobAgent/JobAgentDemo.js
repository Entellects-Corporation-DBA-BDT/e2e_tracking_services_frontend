import { useMemo, useState } from "react";
import { ArrowLeft, Download, FileText, Search } from "lucide-react";
import { demoJobs, sampleResume } from "./demo";
import { matchJob } from "./model";
export default function JobAgentDemo({ onClose }) {
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState("demo-ba");
  const ranked = useMemo(
    () =>
      demoJobs
        .map((job) => ({ ...job, match: matchJob(sampleResume, job.description) }))
        .sort((a, b) => b.match.score - a.match.score),
    []
  );
  const jobs = ranked.filter((job) =>
    (job.title + " " + job.company + " " + job.location).toLowerCase().includes(query.toLowerCase())
  );
  const job = ranked.find((item) => item.id === selected);
  function download() {
    const url = URL.createObjectURL(new Blob([sampleResume], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "demo-business-analyst-resume.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main className="job-agent">
      <header className="ja-hero">
        <div>
          <span className="ja-eyebrow">DEMO - FICTIONAL DATA</span>
          <h1>Try a candidate search</h1>
          <p>
            Explore sample results using the real Resume Match engine. These are fictional jobs, not
            live vacancies. No data is sent to OpenAI or job websites.
          </p>
        </div>
        <button type="button" onClick={onClose}>
          <ArrowLeft size={16} />
          Back to real search
        </button>
      </header>
      <p className="ja-notice" role="status">
        Demo only: applications are disabled. Live search needs the private worker and your
        server-side OpenAI configuration.
      </p>
      <section className="ja-panel">
        <h2>1. Sample candidate</h2>
        <p>
          <strong>Alex Morgan</strong> - Business Analyst - fictional candidate
        </p>
        <p>SQL, Excel, Power BI, Agile, Jira, requirements gathering and UAT.</p>
        <button type="button" onClick={download}>
          <Download size={16} />
          Download sample resume
        </button>
        <details>
          <summary>Read sample resume</summary>
          <pre className="ja-jd">{sampleResume}</pre>
        </details>
      </section>
      <section className="ja-feed" style={{ marginTop: 24 }}>
        <div className="ja-feed-heading">
          <div>
            <h2>2. Search sample jobs</h2>
            <p>{jobs.length} fictional results - weighted keyword matching</p>
          </div>
        </div>
        <label className="ja-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search demo jobs"
            placeholder="Try Business Analyst, remote or New York"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="ja-job-grid">
          {jobs.map((item) => (
            <button
              className={"ja-job " + (selected === item.id ? "selected" : "")}
              type="button"
              key={item.id}
              onClick={() => setSelected(item.id)}
            >
              <div className="ja-job-top">
                <span className="ja-company-icon">DE</span>
                <span className="ja-match">{item.match.score}% match</span>
              </div>
              <small>FICTIONAL DEMO JOB</small>
              <h3>{item.title}</h3>
              <p>{item.company}</p>
              <p>{item.location}</p>
              <footer>View sample job description and matching skills</footer>
            </button>
          ))}
        </div>
        {!jobs.length && (
          <p className="ja-empty">
            No demo jobs match this search. Try another job title or location.
          </p>
        )}
      </section>
      <section className="ja-detail" aria-label="Demo job details">
        <h2>3. Compare resume with job description</h2>
        <div className="ja-detail-grid">
          <article>
            <h3>{job.title}</h3>
            <p className="ja-jd">{job.description}</p>
          </article>
          <aside>
            <h3>
              <FileText size={17} />
              Resume Match: {job.match.score}%
            </h3>
            <p>
              Matched: {job.match.matchedKeywords.map((x) => x.keyword).join(", ") || "None found"}
            </p>
            <p>
              Missing:{" "}
              {job.match.missingKeywords.map((x) => x.keyword).join(", ") || "None detected"}
            </p>
            <small>
              Keyword similarity is not a hiring decision. Live OpenAI tailoring is not run in this
              demo.
            </small>
            <p>
              <button type="button" disabled>
                Submission disabled in demo
              </button>
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
