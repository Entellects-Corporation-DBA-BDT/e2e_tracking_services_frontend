import { useEffect, useMemo, useState } from "react";
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const n = (v) => Number(v || 0).toLocaleString();
const coords = (values, width = 310, height = 105) => {
  const max = Math.max(1, ...values);
  return values.map((value, index) => ({
    x: 12 + index * ((width - 24) / 11),
    y: height - 10 - (Number(value || 0) / max) * (height - 22),
    value: Number(value || 0),
  }));
};
const path = (points) =>
  points.map((p, index) => `${index ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
function SubmissionAnalytics({ yearly = [], fallback = {} }) {
  const years = useMemo(() => yearly.filter((item) => item?.year), [yearly]);
  const [selectedYear, setSelectedYear] = useState(null);
  useEffect(() => {
    if (years.length && !years.some((x) => x.year === selectedYear)) setSelectedYear(years[0].year);
  }, [years, selectedYear]);
  const selected = years.find((x) => x.year === selectedYear);
  if (!selected)
    return (
      <div className="analytics-fallback">
        <div>
          <b>Submissions</b>
          <strong>{n(fallback.submissions ?? fallback.applications)}</strong>
        </div>
        <div>
          <b>Interviews</b>
          <strong>{n(fallback.interviews)}</strong>
        </div>
        <div>
          <b>Placements</b>
          <strong>{n(fallback.placements)}</strong>
        </div>
        <small>Year-wise analytics will appear when the updated home endpoint is deployed.</small>
      </div>
    );
  const series = [
    {
      key: "submissions",
      label: "Submissions",
      className: "submission",
      points: coords(selected.months.map((m) => m.submissions)),
    },
    {
      key: "interviews",
      label: "Interviews",
      className: "interview",
      points: coords(selected.months.map((m) => m.interviews)),
    },
    {
      key: "placements",
      label: "Placements",
      className: "placement",
      points: coords(selected.months.map((m) => m.placements)),
    },
  ];
  return (
    <div className="year-analytics">
      <header>
        <div>
          <strong>Submissions Overview</strong>
          <small>Year-wise application performance</small>
        </div>
        <nav>
          {years.map((item) => (
            <button
              key={item.year}
              className={selectedYear === item.year ? "active" : ""}
              onClick={() => setSelectedYear(item.year)}
            >
              {item.year}
            </button>
          ))}
        </nav>
      </header>
      <section className="year-totals">
        {series.map((item) => (
          <span key={item.key}>
            <i className={item.className} />
            <small>{item.label}</small>
            <b>{n(selected[item.key])}</b>
          </span>
        ))}
      </section>
      <div className="year-line-chart">
        <svg
          viewBox="0 0 310 126"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${selectedYear} submissions, interviews and placements graph`}
        >
          <g className="chart-grid">
            <path d="M12 20H298M12 45H298M12 70H298M12 95H298" />
          </g>
          {series.map((item) => (
            <g className={`line-series ${item.className}`} key={item.key}>
              <path d={path(item.points)} />
              {item.points.map((point, index) => (
                <circle key={index} cx={point.x} cy={point.y} r="2.8">
                  <title>
                    {months[index]} {item.label}: {n(point.value)}
                  </title>
                </circle>
              ))}
            </g>
          ))}
          {months.map((month, index) => (
            <text key={month} x={12 + index * (286 / 11)} y="121">
              {month}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
export default SubmissionAnalytics;
