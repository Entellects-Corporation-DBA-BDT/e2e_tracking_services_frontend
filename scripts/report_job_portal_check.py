from pathlib import Path
import json, csv, re

r = Path(__file__).resolve().parents[1]
d = json.loads((r / ".server-audit/job-source-discovery-fallback.json").read_text())
sources = json.loads((r / "src/features/jobAgent/sources.json").read_text(encoding="utf-8-sig"))
results = {x["sourceId"]: x for x in d["results"]}
if len(results) != len(sources):
    raise SystemExit("Portal check is incomplete; final report not generated.")
o = r / "docs/deliverables"
o.mkdir(parents=True, exist_ok=True)
rows = []
jobs = {}
for s in sources:
    x = results[s["id"]]
    rows.append([s["name"], x["count"], x["state"], x.get("method", ""), x["message"], s["url"]])
    for j in x.get("jobs", []):
        jobs.setdefault(j["url"], {**j, "sourceName": s["name"]})
with (o / "Job_Agent_Portal_Check_2026-11-25.csv").open("w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(
        [
            "Portal",
            "Matching descriptions retrieved",
            "Status",
            "Method",
            "Result detail",
            "Portal URL",
        ]
    )
    w.writerows(rows)
with (o / "Job_Agent_Retrieved_Jobs_2026-11-25.csv").open(
    "w", newline="", encoding="utf-8-sig"
) as f:
    w = csv.writer(f)
    w.writerow(["Portal", "Title", "Company", "Location", "Title category", "Original job URL"])
    w.writerows(
        [
            [
                j["sourceName"],
                j["title"],
                j.get("company", ""),
                j.get("location", ""),
                (
                    "Full Stack title"
                    if re.search(r"full[ -]?stack", j["title"], re.I)
                    else "Related technical title"
                ),
                j["url"],
            ]
            for j in jobs.values()
        ]
    )
lines = [
    "JOB AGENT - ALL-PORTAL READ-ONLY CHECK",
    "Check date: 25 November 2026 (Asia/Calcutta)",
    "Role: " + d["role"],
    "Portals attempted: " + str(len(results)),
    "Matching descriptions retrieved (sum per portal): "
    + str(sum(x["count"] for x in results.values())),
    "Unique original URLs: " + str(len(jobs)),
    "Titles explicitly containing Full Stack/Fullstack: "
    + str(sum(bool(re.search(r"full[ -]?stack", j["title"], re.I)) for j in jobs.values())),
    "Portals yielding descriptions: " + str(sum(x["count"] > 0 for x in results.values())),
    "",
    "Results include related technical titles accepted by the agent role filter; consult the job CSV title category. Counts describe retrieved matching/related listings, not total vacancies on each website. Zero means no readable matching descriptions were retrieved, not proof that the portal has no jobs. Search is bounded to three listing pages, 32 detail links per portal and its time limit, with indexed fallback when applicable. No posting-date restriction was used. No candidate resumes/accounts were used and no applications were submitted.",
    "",
]
for name, count, state, method, message, url in rows:
    lines.extend([name + " - " + str(count), "  " + message, "  " + url, ""])
(o / "Job_Agent_Portal_Check_2026-11-25.txt").write_text("\n".join(lines), encoding="utf-8")
print(
    json.dumps(
        {
            "portals": len(results),
            "retrieved": sum(x["count"] for x in results.values()),
            "unique_urls": len(jobs),
            "positive_sources": sum(x["count"] > 0 for x in results.values()),
        }
    )
)
