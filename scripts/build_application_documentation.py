from pathlib import Path
import json, re, html, datetime
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    PageBreak,
    LongTable,
    TableStyle,
    KeepTogether,
)
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER

R = Path(__file__).resolve().parents[1]
O = R / "docs/deliverables"
O.mkdir(parents=True, exist_ok=True)
D = json.loads((R / ".server-audit/application-audit/database.json").read_text())
I = json.loads((R / ".server-audit/application-audit/inventory.json").read_text())
B = Path("C:/xampp/htdocs/E2E_Tracking")
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="SmallText", fontSize=8, leading=11, spaceAfter=5))
styles["BodyText"].fontSize = 9
styles["BodyText"].leading = 13
story = []


def para(t, style="BodyText"):
    t = re.sub(r"(?i)(sk-proj-|sk-)[A-Za-z0-9_-]+", "[secret omitted]", str(t))
    story.append(Paragraph(html.escape(t).replace("\n", "<br/>"), styles[style]))


def head(t):
    para(t, "Heading1")


def sub(t):
    para(t, "Heading2")


def table(rows, widths=None):
    cells = [[Paragraph(html.escape(str(c)), styles["SmallText"]) for c in row] for row in rows]
    t = LongTable(cells, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5edfa")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.HexColor("#93a6c5")),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f6f8fc")]),
            ]
        )
    )
    story.append(t)
    story.append(Spacer(1, 10))


def log(name):
    p = R / ".server-audit" / name
    if not p.exists():
        return ""
    b = p.read_bytes()
    return b.decode("utf-16" if b.startswith(b"\xff\xfe") else "utf-8", errors="replace")


para("E2E TRACKING", "Title")
para("Application guide and verification report", "Title")
para("Frontend, PHP API, database, workflows and operations", "Heading2")
para("Local review: 20 November 2026 | Evidence-based edition")
para(
    "Internal technical documentation. Contains schema and design information, but excludes credentials, resume contents, account rows and password hashes. Share only with authorized recipients."
)
para(
    "This is a local source and test review, not certification that every production workflow or external service is error-free. The deployed environment, real accounts and external integrations were not exhaustively tested."
)
story.append(PageBreak())
head("1. Reading guide and executive assessment")
para(
    "Read sections 2-5 for the product and architecture; 6-8 for security, deployment and verification; the appendices provide module documentation, frontend/API source catalogs and the complete local schema dictionary. The separate interview text is designed for spoken explanation."
)
para(
    "The application combines recruitment operations and employee services in one permission-controlled dashboard. TeamFlow adds candidate project work, issues, attendance and weekly timesheets. Supporting tools cover communication, documents, payroll, workshops and AI-assisted recruitment."
)
para(
    "Release assessment: do not describe the application as fully verified or production-secure. Resolve the JWT configuration finding and failing frontend checks, reconcile employee references, and complete deployment-specific acceptance tests before approving a release."
)
table(
    [
        ["Area", "Fresh local evidence"],
        [
            "PHP",
            "118 active PHP files checked; all passed syntax lint. Syntax does not establish behavioral correctness.",
        ],
        [
            "Frontend",
            "54 suites: 52 passed, 2 failed. 233 executed tests: 232 passed, 1 failed; one suite could not load.",
        ],
        [
            "Database",
            "80 base tables, MariaDB 10.4.32; read-only metadata and 13 aggregate integrity checks.",
        ],
        [
            "Build",
            "Production assets generated; compiled with lint and bundle-size warnings. PowerShell wrapper returned exit 1 after native stderr output, so this is not a clean zero-exit CI gate.",
        ],
        [
            "Browser",
            "Fresh synthetic chat checks passed: dates, search, reply/send, mobile, dark mode and reduced motion.",
        ],
        ["Worker", "22 of 22 Node worker tests passed."],
        ["Gateway", "Isolated Job Agent JWT/recruiting/owner/scope fixture checks passed."],
        [
            "Profile policy",
            "Pure policy checks passed: OWN-only fallback and no new administration/edit grants.",
        ],
        [
            "Production",
            "Remote deployment, real email, payroll exports with live records and real application submission were not exercised.",
        ],
    ],
    [90, 420],
)
head("2. Product boundaries, users and modules")
para(
    "Primary users are administrators, HR staff, recruiters, developers, employees and TeamFlow candidates. Position permissions and per-user overrides control resource actions; data scope distinguishes OWN from ALL. UI visibility improves usability while server-side authorization is the enforcement boundary."
)
modules = {
    "Recruiting and bench sales": "Manage candidate pipelines, applications/submissions, jobs, vendor relationships, hot lists and recruiter activity. Dashboard analytics summarize operational records. Real outcomes and business status rules must be validated with the business owner.",
    "Employee services": "Profiles, personal and family information, education, employment, banking/payroll details, ID cards, photos, documents, attendance, leave and work status. Collection and photo services separate structured data from binary uploads.",
    "TeamFlow": "Candidate profiles link to existing E2E users. Projects, teams, assignments, issue detail pages, reports, candidate attendance and versioned weekly timesheets support collaborative work. Normal employee attendance and candidate work sessions have different policy implementations.",
    "Chat and notifications": "Conversation membership, messages, replies and activity notifications. Calendar date groups show Today, Yesterday or a date; loaded history can be searched. Background refresh is not evidence of a WebSocket architecture.",
    "Documents and onboarding": "Document reminders, W2 workflows and token-based public employee onboarding. Public onboarding needs strict invitation validation and careful handling of personal information.",
    "Workshops": "Meeting records, attendees and photos with resource permissions and upload handling.",
    "AI tools": "Resume matching, interview preparation, duplicate checks, document checks and Job Application Agent. Browser tools and server/edge gateways have different execution and deployment requirements.",
    "Job Application Agent": "Recruiter selects a candidate and resume/preferences; a private Node/Chromium worker extracts a role, searches the 26-source registry, fetches descriptions, scores and prepares truthful resume evidence. Every source can be attempted, but blocked portals and missing details prevent complete coverage. Live submission adapters are not enabled for all portals; search/preparation must not be presented as universal automatic submission.",
}
for k, v in modules.items():
    sub(k)
    para(v)
head("3. Architecture and request lifecycle")
para(
    "Browser React application -> Axios API client -> PHP index/router -> authentication and permission middleware -> module controller/model/services -> MariaDB. Binary files use protected storage/proxy routes. Job Agent additionally uses PHP gateway -> private Node worker -> Chromium/public job sources and server-configured OpenAI. Some AI tools use a separate edge gateway."
)
para(
    "Frontend: React 19, React Router 7, react-scripts 5, Axios, CSS/theme components, Recharts and document/PDF libraries. Backend: PHP with mysqli, modular route/controller/model files, JWT authentication and shared permission helpers. Database: MariaDB 10.4.32 locally with InnoDB tables. This is a modular application; it is not deployed evidence of independently managed microservices."
)
sub("Login and authorization")
para(
    "POST /auth/login validates required credentials, checks login throttling, verifies the password hash and active user/position, and issues a token with a 24-hour expiry. /auth/me and permissions require authentication. Root and login pages validate saved sessions, then open /dashboard/my-profile. Network failure offers recovery; invalid sessions are cleared. PermissionContext refreshes visible-page authorization; server-side checks remain authoritative."
)
sub("Data and file flow")
para(
    "A typical form reads server data, validates input, posts through an authenticated client and refreshes the view after success. Uploads use multipart FormData; the browser sets the boundary. File metadata and binary storage must remain consistent. Legacy TeamFlow attachments can be missing and should display Awaiting upload. Never expose a private filesystem path as a public download URL."
)
sub("Time handling")
para(
    "Business dates use America/New_York in the application. TeamFlow live shifts use UTC instants for the nine-hour cutoff; rendered chat dates use the viewer calendar. Do not use a fixed UTC offset across daylight-saving changes. Verify hosting timezone, database session timezone and scheduler environment together."
)
head("4. Main user journeys and acceptance criteria")
for title, text in [
    (
        "Recruiter workflow",
        "Sign in -> profile -> authorized recruiting resources -> create/update candidate/application -> attach appropriate documents -> progress status -> inspect dashboard totals. Verify record ownership, validation, duplicate handling, audit history and unauthorized denial.",
    ),
    (
        "Employee self service",
        "Sign in -> own profile -> view ID card/photo/details -> edit only permitted fields -> attendance and leave. Confirm another employee cannot be accessed by changing an identifier. Photo rendering should preserve proportions and use initials when absent.",
    ),
    (
        "Candidate workplace",
        "Candidate profile -> assigned project -> issue full page -> work session -> weekly draft -> submit -> authorized review. Verify project membership, OWN scope, submitted/approved locks and audit reasons.",
    ),
    (
        "Missed clock-out",
        "Start a live candidate shift; after nine elapsed hours the server records the exact cutoff. The scheduler closes overdue sessions even without visits, and API reconciliation catches delays. The next visit allows Clock In. Legacy incomplete source records are retained for review rather than assigned invented hours.",
    ),
    (
        "Chat",
        "Open a permitted conversation -> inspect date dividers -> load earlier history -> search loaded messages -> send/reply if authorized. Test midnight rollover, viewer timezone, mobile, keyboard focus, dark mode and preserved scroll position.",
    ),
    (
        "Job search",
        "Configure the private worker, select the candidate/resume and preferences, run search, inspect per-source outcomes and verified job descriptions, review matching/preparation. Test with fictional data first. Search may return zero or partial results; do not treat a portal attempt as a successful listing fetch.",
    ),
]:
    sub(title)
    para(text)
head("5. Database assessment and design")
para(
    "Metadata was read in a read-only transaction. The existing local database service was started for these checks. No application migrations or business-record edits were performed by the metadata audit. TABLE_ROWS values in MariaDB metadata are estimates, so the dictionary intentionally does not present them as exact record counts."
)
para(
    "The local schema has "
    + str(sum(len(t["foreign_keys"]) for t in D["tables"].values()))
    + " declared foreign-key column relationships. The application also enforces relationships in code. Legacy/base and teamflow-prefixed structures coexist; similarly named tables are not interchangeable. A backup-named table is present and should be classified by retention policy before removal."
)
table(
    [["Aggregate check", "Result"]]
    + [[x["name"], str(x.get("orphan_count", x.get("count")))] for x in D["checks"]],
    [390, 120],
)
para(
    "Six positive users.employee_id values did not match employees.id in this local snapshot. This is a reconciliation finding under the numeric employee-link assumption, not authorization to delete accounts. Confirm legacy identifier semantics, identify the affected accounts privately, then repair only with an approved mapping. The other listed checks returning zero do not prove all possible business relationships are valid."
)
head("6. Security findings and remediation")
findings = [
    (
        "HIGH - JWT signing configuration",
        "config/jwt.php contains a hardcoded placeholder signing secret. The verifier uses handwritten HMAC validation and treats expiry as optional. Login issues expiry, but the verifier should require it. Rotate to an environment-managed random secret, invalidate old sessions, use a maintained JWT verifier with explicit algorithm and required expiry/issuer/audience rules, then test invalid, expired and missing-claim tokens. No token-forging or live exploitation was performed.",
    ),
    (
        "MEDIUM - Browser-readable token",
        "The session cookie is created by JavaScript and therefore cannot be HttpOnly. SameSite=Lax and HTTPS Secure settings help, but XSS could expose the token. Evaluate server-set HttpOnly session cookies with CSRF protection and a compatible authentication design. Do not claim this hardening is implemented.",
    ),
    (
        "MEDIUM - Deployment API default",
        "Production fallback in src/Config/env.js points to localhost unless overridden. Set the intended HTTPS API base URL at build time and verify actual browser requests after deployment. This source default does not establish that the remote deployment is currently misconfigured.",
    ),
    (
        "MEDIUM - Incomplete regression gate",
        "The full frontend run is not green: PublicEmployeeOnboarding has one assertion failure, and App.test cannot resolve react-router-dom in the Jest environment. Investigate harness compatibility and profile field policy; do not weaken the policy merely to satisfy an old assertion.",
    ),
    (
        "MEDIUM - Employee link reconciliation",
        "Six unmatched positive employee links require private investigation. Preserve accounts and business history while correcting verified mappings.",
    ),
    (
        "REVIEW - Webroot and sensitive files",
        "The root Apache rewrite file keeps real files/directories directly accessible. Confirm server-level deny rules for backups, configuration, private SQL, scripts, storage and dotfiles. PHP execution is not a substitute for access control on SQL/JSON/archive files. Folder location alone does not prove exposure; production HTTP access controls were not exhaustively probed.",
    ),
]
for a, b in findings:
    sub(a)
    para(b)
para(
    "Positive source controls include prepared statements in authentication, password_verify, active-user/position checks, login-attempt throttling, CORS allowlisting, server-side resource/scope checks, safe internal redirects and server-bound worker ownership. These controls require negative-path tests across every endpoint; their presence in shared helpers is not proof of universal use."
)
head("7. Deployment, configuration and operations")
para(
    "Deploy a complete matching frontend build and PHP backend revision. Preserve directory structure and protect private files. Back up database and uploads before migrations. Review migration ordering and destructive statements manually; do not bulk-import all historical SQL into an existing production database."
)
table(
    [
        ["Component", "Required setup"],
        [
            "React",
            "npm ci; set REACT_APP_ENV and REACT_APP_API_BASE_URL appropriately; npm run build; serve build/ over HTTPS with SPA routing.",
        ],
        [
            "PHP",
            "Supported PHP runtime with mysqli and required extensions; install composer.lock dependencies; configure database, signing and mail settings privately; configure rewrites and CORS.",
        ],
        [
            "Database",
            "Separate application database/user; least privilege; utf8mb4; reviewed migrations; tested backup and restore. Local snapshot is MariaDB 10.4.32, so test migration compatibility against the actual hosting version.",
        ],
        [
            "Job Agent",
            "Node >=20.19, Playwright/Chromium, persistent service, private .env, loopback/private gateway, encrypted storage and restricted permissions. PHP-only shared hosting cannot host this worker as a persistent browser service.",
        ],
        [
            "Scheduler",
            "Configure TeamFlow shift-closing CLI every minute and required reminder jobs with the correct database environment. Do not execute reminder mail jobs during a non-sending audit.",
        ],
        [
            "AI",
            "Keep provider secrets server-side; configure worker or edge gateway as documented; verify budget, errors and retention. Do not put provider API keys in React environment variables.",
        ],
    ],
    [90, 420],
)
para(
    "Environment variable names are configuration interfaces, not values to copy between environments. Common interfaces include DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, REACT_APP_ENV, REACT_APP_API_BASE_URL and OPENAI_API_KEY. Consult the component templates for the complete current list. Never commit .env, encryption keys, gateway tokens, credentials, resumes or private SQL dumps."
)
para(
    "Operations checklist: monitor API errors and scheduler results; maintain structured audit logs without secrets; rotate credentials; review account activation and permissions; monitor disk/upload growth; patch dependencies; back up database and binaries together; test restore in isolation; track failed/uncertain external submissions without automatic duplicate retry. Record retention and consent rules for candidate data with the business owner."
)
head("8. Verification record and limitations")
for name in [
    "application-build.log",
    "application-worker-tests.log",
    "application-gateway-tests.log",
    "application-chat-browser.log",
]:
    s = log(name)
    sub(name)
    tail = s[-3500:]
    lines = [l for l in tail.splitlines() if l.strip()]
    para("\n".join(lines[-22:]), "SmallText")
para(
    "Full frontend log: .server-audit/application-full-tests.log. Static evidence: .server-audit/application-audit/inventory.json. Database evidence: .server-audit/application-audit/database.json. These private evidence files are local and are not embedded with account data. Existing historical browser evidence is useful context but is not a fresh end-to-end verification of every route."
)
para(
    "Not verified exhaustively: live hosting configuration; every role/record/action combination; every mutation endpoint; all mail delivery, document reminder schedules and payroll outcomes; real portal authentication/CAPTCHA and applications; performance under production load; accessibility conformance; disaster recovery; vulnerability absence. No real candidate application was submitted during this audit."
)
para(
    "Recommended release gate: fix high findings; restore a green regression run; test all major journeys with separate role fixtures; confirm schema/migration status; test upload/download authorization and invitation expiry; inspect production API configuration and private-file denial; test backup restore; verify scheduler and mail with controlled recipients; conduct business-owner acceptance testing."
)
head("Appendix A. Existing feature specifications")
para(
    "The following repository documents are included as implementation notes for completeness. Their historical test/deployment statements are not automatically fresh audit results. The current verification record and findings above take precedence. Commands are examples to adapt to the target environment."
)
for p in sorted((R / "docs").glob("*.md")):
    if p.name in ["reference-theme.md"]:
        continue
    story.append(PageBreak())
    sub(p.name)
    for line in p.read_text(encoding="utf-8-sig", errors="replace").splitlines():
        if not line.strip():
            continue
        line = line.strip()
        line = re.sub(r"!\[[^]]*\]\([^)]*\)", "[image reference]", line)
        line = re.sub(r"\[([^]]+)\]\(([^)]+)\)", r"\1 (\2)", line)
        if len(line) > 2500:
            line = line[:2500] + " [long source line shortened]"
        para(line.replace("**", "").replace("`", ""), "SmallText")
head("Appendix B. Frontend route and API client catalog")
para(
    "Generated from local JavaScript literals. Dynamic/template paths may contain expressions, and this is a source navigation aid rather than an exhaustive HTTP contract. Consult the named file and PHP route handler for validation, payload fields and authorization."
)
for f in I["frontend_files"]:
    if f.get("is_test"):
        continue
    if f.get("routes") or f.get("http_calls"):
        sub(f["path"])
        if f.get("routes"):
            para("Routes: " + ", ".join(f["routes"]), "SmallText")
        for x in f.get("http_calls", []):
            para(x["method"] + " " + x["path"], "SmallText")
head("Appendix C. Backend route, module and migration catalog")
para(
    "Route literals below are extracted from active PHP route files. Paths containing regular expressions or template placeholders require interpretation in the handler. The method, request validation and resource permission must be confirmed together in source; this is not an OpenAPI specification."
)
for rp in sorted((B / "modules").glob("*/routes.php")):
    raw = rp.read_text(encoding="utf-8-sig", errors="replace")
    paths = sorted(set(re.findall(r"['\"](/[^'\"\n]{1,180})['\"]", raw)))
    sub(rp.relative_to(B).as_posix())
    para(
        "Referenced paths: " + ("; ".join(paths) or "(dispatch is dynamic; inspect handler)"),
        "SmallText",
    )

para(
    "Every active PHP source file below passed php -l. Function names are generated source navigation references; lint does not verify permission coverage or runtime behavior. Legacy archives, vendor code, binaries and source-dump directories were excluded from this active-code inventory."
)
for f in I["backend_files"]:
    sub(f["path"])
    para(
        str(f["lines"])
        + " lines. Functions: "
        + (", ".join(f["functions"]) or "(none declared)").replace("_", "_"),
        "SmallText",
    )
sub("Migration files")
para(
    "Historical SQL is listed for traceability. Do not execute this entire list on an existing environment. Destructive-token detection is heuristic and requires manual context review."
)
for m in I["backend_migrations"]:
    para(str(m), "SmallText")
head("Appendix D. Complete local database dictionary")
para(
    "All 80 base tables and columns are listed from information_schema. Types, nullability, key markers, indexes and declared references describe the local snapshot. Semantic field validation, encryption and business meaning must also be checked in the corresponding module. No actual data values or defaults containing sensitive content are included."
)
for name, t in D["tables"].items():
    sub(name)
    para("Engine: " + str(t["ENGINE"]) + " | Collation: " + str(t["TABLE_COLLATION"]), "SmallText")
    table(
        [["Column", "Type", "Null", "Key / extra"]]
        + [
            [
                c["COLUMN_NAME"],
                c["COLUMN_TYPE"],
                c["IS_NULLABLE"],
                c["COLUMN_KEY"] + " " + c["EXTRA"],
            ]
            for c in t["columns"]
        ],
        [175, 170, 35, 130],
    )
    inds = {}
    for x in t["indexes"]:
        inds.setdefault(x["INDEX_NAME"], []).append(x["COLUMN_NAME"])
    para(
        "Indexes: " + "; ".join(k + " (" + ", ".join(v) + ")" for k, v in inds.items()), "SmallText"
    )
    if t["foreign_keys"]:
        para(
            "References: "
            + "; ".join(
                x["COLUMN_NAME"]
                + " -> "
                + x["REFERENCED_TABLE_NAME"]
                + "."
                + x["REFERENCED_COLUMN_NAME"]
                for x in t["foreign_keys"]
            ),
            "SmallText",
        )
para(
    "End of application guide. Re-run verification after material code, schema, dependency or hosting changes.",
    "SmallText",
)


def page(c, d):
    c.setStrokeColor(colors.HexColor("#cad5e5"))
    c.line(42, 39, 553, 39)
    c.setFont("Helvetica", 8)
    c.setFillColor(colors.HexColor("#53627a"))
    c.drawString(42, 27, "E2E Tracking | Internal application guide | 20 Nov 2026")
    c.drawRightString(553, 27, str(d.page))


class GuideDoc(SimpleDocTemplate):
    def afterFlowable(self, f):
        if isinstance(f, Paragraph) and f.style.name == "Heading1":
            key = "section-" + str(self.seq.nextf("section"))
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(f.getPlainText(), key, 0, False)


file = O / "E2E_Tracking_Application_Guide.pdf"
GuideDoc(
    str(file),
    pagesize=(595, 842),
    rightMargin=42,
    leftMargin=42,
    topMargin=42,
    bottomMargin=52,
    title="E2E Tracking Application Guide and Verification Report",
    author="E2E Tracking project documentation",
).build(story, onFirstPage=page, onLaterPages=page)
print(file)
