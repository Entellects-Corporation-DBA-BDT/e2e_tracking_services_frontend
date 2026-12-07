/* Local production-build browser checks using synthetic data and intercepted API requests. */
const fs = require("fs"),
  path = require("path"),
  http = require("http"),
  { spawn } = require("child_process"),
  WebSocket = require("ws"),
  assert = require("assert/strict");
const root = process.cwd(),
  out = path.join(root, ".server-audit/workplace-browser");
fs.mkdirSync(out, { recursive: true });
const downloads = path.join(out, "downloads-" + Date.now());
fs.mkdirSync(downloads);
const server = http.createServer((req, res) => {
  let file = path.resolve(
    root,
    "build",
    "." + decodeURIComponent(new URL(req.url, "http://local").pathname)
  );
  if (!file.startsWith(path.join(root, "build") + path.sep)) {
    res.writeHead(400);
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory())
    file = path.join(root, "build/index.html");
  res.setHeader(
    "Content-Type",
    file.endsWith(".js")
      ? "application/javascript"
      : file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".json")
          ? "application/json"
          : file.endsWith(".png")
            ? "image/png"
            : file.endsWith(".svg")
              ? "image/svg+xml"
              : "text/html"
  );
  fs.createReadStream(file).pipe(res);
});
const names = {
  profile: ["My Profile", "/dashboard/my-profile", "profile"],
  teamflow_timesheets: ["Timesheets", "/dashboard/teamflow/timesheets", "teamflow-timesheets"],
  teamflow_projects: ["Projects", "/dashboard/teamflow/projects", "teamflow-projects"],
  teamflow_attendance: ["Attendance", "/dashboard/teamflow/attendance", "teamflow-attendance"],
  teamflow_reports: ["Reports", "/dashboard/teamflow/reports", "teamflow-reports"],
  teamflow_issues: ["Issues", "/dashboard/teamflow/issues", "teamflow-issues"],
  chat: ["Messages", "/dashboard/chat", "chat"],
  chat_notifications: ["Notifications", "/dashboard/notifications", "chat-notifications"],
};
const profile = {
  user: {
    id: 601,
    position_id: 9,
    nick_name: "Synthetic Candidate",
    email: "synthetic@example.test",
    is_teamflow_candidate: true,
    teamflow_candidate_id: 9,
  },
  resources: Object.entries(names).map(([resource, [display_name, route, component_key]], i) => ({
    id: i + 1,
    resource,
    display_name,
    route,
    component_key,
    resource_type: "PAGE",
    permissions: { view: true, create: true, edit: true, delete: true, export: true, assign: true },
    scope: "OWN",
  })),
};
let entries = [
    {
      id: 14,
      user_id: 601,
      candidate_id: 9,
      user_name: "Synthetic Candidate",
      year: 2026,
      week_no: 46,
      entry_type: "project",
      project_id: 4,
      project_name: "Candidate Portal",
      task_name: "Daily work (automatic)",
      worked_on: "Built candidate onboarding and review screens",
      source_type: "attendance",
      mon_hours: 8,
      tue_hours: 7.5,
      wed_hours: 0,
      thu_hours: 0,
      fri_hours: 0,
      sat_hours: 0,
      sun_hours: 0,
      total_hours: 15.5,
      status: "Draft",
      revision: 2,
    },
  ],
  messages = [],
  sentWeek = null,
  reviewed = false,
  assigned = false,
  notices = [];
const candidateData = {
  id: 9,
  user_id: 601,
  candidate_code: "TF-C-0009",
  username: "synthetic@example.test",
  account_status: "Active",
  firstname: "Synthetic",
  lastname: "Candidate",
  contact_info: "555 0100",
  current_address: "Example Street, Sample City",
  profile: {
    professional_title: "Frontend Developer",
    about: "Building clear and accessible workplace experiences.",
  },
  collection: {
    schema_version: 2,
    education: [],
    documents: [],
    employment: [],
    certifications: [],
    references: [],
    siblings: [],
    has_experience: false,
  },
};
let candidatePhotoSaved = false,
  portraitBase64 = "";
const dayKeys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  total = (r) => dayKeys.reduce((n, d) => n + Number(r[d + "_hours"] || 0), 0);
const weekData = (q) => {
  const year = Number(q.get("year") || 2026),
    week = Number(q.get("week_no") || 46),
    admin = profile.user.position_id === 2,
    candidate = admin ? (q.get("candidate_id") ? Number(q.get("candidate_id")) : null) : 9;
  const monday = new Date(Date.UTC(year, 0, 4));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + (week - 1) * 7);
  const days = dayKeys.map((key, i) => {
    const d = new Date(monday);
    d.setUTCDate(d.getUTCDate() + i);
    return { key, date: d.toISOString().slice(0, 10), max_hours: 24 };
  });
  let rows = entries.filter(
    (r) => r.year === year && r.week_no === week && (!candidate || r.candidate_id === candidate)
  );
  if (q.get("status")) rows = rows.filter((r) => r.status === q.get("status"));
  return {
    week: { year, week_no: week, days },
    entries: rows,
    daily_work: candidate
      ? [
          {
            id: 81,
            login_time: days[0].date + " 09:00:00",
            logout_time: days[0].date + " 17:00:00",
            project_name: "Candidate Portal",
            module_name: "Onboarding & review",
            working_on: "Build the weekly work experience",
            worked_on: "Implemented the candidate portal and approval workflow",
            progress_percent: 85,
            linked_entries: 1,
            daily_hours: { mon: 8 },
          },
        ]
      : [],
    summary: {
      today_hours: 0,
      week_hours: rows.reduce((n, r) => n + total(r), 0),
      pending: rows.filter((r) => r.status === "Pending").length,
      approved: rows.filter((r) => r.status === "Approved").length,
      status: rows[0]?.status || "Draft",
    },
    scope: admin ? "ALL" : "OWN",
    candidate_id: candidate,
    permissions: {
      view: true,
      create: true,
      edit: true,
      delete: true,
      export: true,
      approve: admin,
      reject: admin,
    },
  };
};
(async () => {
  await new Promise((r) => server.listen(4194, "127.0.0.1", r));
  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--remote-debugging-port=9364",
      "--user-data-dir=" + path.join(out, "chrome-" + Date.now()),
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" }
  );
  let ws;
  try {
    let tabs;
    for (let i = 0; i < 80; i++) {
      try {
        tabs = await (await fetch("http://127.0.0.1:9364/json")).json();
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    assert(tabs, "Chrome did not start");
    ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
    await new Promise((r) => ws.on("open", r));
    let serial = 0;
    const pending = new Map(),
      errors = [];
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++serial,
          timer = setTimeout(() => {
            pending.delete(id);
            reject(Error("Timeout " + method));
          }, 30000);
        pending.set(id, {
          resolve: (r) => {
            clearTimeout(timer);
            resolve(r);
          },
          reject,
        });
        ws.send(JSON.stringify({ id, method, params }));
      });
    const headers = [
      { name: "Content-Type", value: "application/json" },
      { name: "Access-Control-Allow-Origin", value: "http://127.0.0.1:4194" },
      { name: "Access-Control-Allow-Headers", value: "Authorization, Content-Type" },
      { name: "Access-Control-Allow-Methods", value: "GET, POST, PATCH, DELETE, OPTIONS" },
    ];
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      if (m.id) {
        const q = pending.get(m.id);
        if (q) {
          pending.delete(m.id);
          m.error ? q.reject(Error(m.error.message)) : q.resolve(m.result || {});
        }
      }
      if (m.method === "Runtime.exceptionThrown")
        errors.push(
          m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text
        );
      if (m.method === "Fetch.requestPaused")
        (async () => {
          const { request, requestId } = m.params;
          if (request.method === "OPTIONS") {
            await send("Fetch.fulfillRequest", {
              requestId,
              responseCode: 200,
              responseHeaders: headers,
              body: "",
            });
            return;
          }
          const url = new URL(request.url),
            idx = url.pathname.indexOf("/teamflow/"),
            route = idx >= 0 ? url.pathname.slice(idx) : "",
            json =
              request.postData && request.headers["Content-Type"]?.includes("application/json")
                ? JSON.parse(request.postData)
                : (() => {
                    try {
                      return JSON.parse(request.postData || "{}");
                    } catch {
                      return {};
                    }
                  })();
          let body = { success: true, data: [] },
            status = 200;
          if (url.pathname.endsWith("/auth/me")) body = profile;
          else if (route === "/teamflow/profile") {
            if (request.method === "POST") candidatePhotoSaved = true;
            body = {
              success: true,
              can_edit: true,
              can_manage: false,
              data: { ...candidateData, photo: candidatePhotoSaved ? { id: 501 } : null },
            };
          } else if (route === "/teamflow/files/501") {
            await send("Fetch.fulfillRequest", {
              requestId,
              responseCode: 200,
              responseHeaders: [
                ...headers.filter((h) => h.name !== "Content-Type"),
                { name: "Content-Type", value: "image/jpeg" },
              ],
              body: portraitBase64,
            });
            return;
          } else if (route === "/teamflow/attendance/insights")
            body = {
              success: true,
              data: {
                can_clock: true,
                open_session: null,
                summary: { days_worked: 12, total_hours: 88, completed_sessions: 12, holidays: 1 },
                sessions: [
                  {
                    id: 81,
                    project_id: 4,
                    project_name: "Candidate Portal",
                    module_name: "Onboarding",
                    login_time: "2026-11-02 09:00:00",
                    logout_time: "2026-11-02 17:00:00",
                    duration_seconds: 28800,
                    progress_percent: 85,
                    working_on: "Build the portal",
                    worked_on: "Completed onboarding",
                  },
                ],
                days: Array.from({ length: 30 }, (_, i) => ({
                  date: "2026-11-" + String(i + 1).padStart(2, "0"),
                  status: i < 12 ? "Present" : "No entry",
                  hours: i < 12 ? 7.5 : 0,
                  session_ids: i === 1 ? [81] : [],
                })),
                timesheets: [],
              },
            };
          else if (route === "/teamflow/projects")
            body = {
              success: true,
              data: [
                {
                  id: 4,
                  name: "Candidate Portal",
                  projectKey: "PORTAL",
                  type: "Web application",
                  description:
                    "A welcoming experience for candidates, from onboarding to daily work and team reviews.",
                  lead_name: "Synthetic Candidate",
                  created_at: "2026-11-13",
                },
                {
                  id: 5,
                  name: "Team Analytics",
                  projectKey: "INSIGHT",
                  type: "Data platform",
                  description:
                    "Turn daily activity into useful insights. Collaborate on reporting, dashboards and delivery metrics.",
                  lead_name: "Synthetic Teammate",
                  created_at: "2026-11-10",
                },
                {
                  id: 6,
                  name: "Design System",
                  projectKey: "DESIGN",
                  type: "Design",
                  description:
                    "Shared patterns, accessible components and thoughtful interactions for every workplace screen.",
                  lead_name: "Synthetic Candidate",
                  created_at: "2026-11-09",
                },
              ],
              total: 3,
              total_pages: 1,
              page: 1,
              scope: "OWN",
              permissions: { create: true, edit: true, export: true },
            };
          else if (route === "/teamflow/reports")
            body = {
              success: true,
              data: [
                {
                  id: 1,
                  user_name: "Synthetic Candidate",
                  reportText:
                    "Completed the candidate onboarding workflow and verified the weekly review experience.",
                  createdAt: "2026-11-13",
                },
              ],
              total: 1,
              total_pages: 1,
              page: 1,
              scope: "OWN",
              permissions: { create: true, edit: true, export: true },
            };
          else if (route === "/teamflow/options")
            body = {
              success: true,
              data: {
                users: [
                  {
                    id: 9,
                    user_id: 601,
                    name: "Synthetic Candidate",
                    username: "synthetic@example.test",
                  },
                  {
                    id: 10,
                    user_id: 602,
                    name: "Synthetic Teammate",
                    username: "teammate@example.test",
                  },
                ],
                projects: [{ id: 4, name: "Candidate Portal" }],
              },
            };
          else if (route === "/teamflow/timesheets/weekly")
            body = { success: true, data: weekData(url.searchParams) };
          else if (route === "/teamflow/timesheets/weekly/save") {
            sentWeek = json;
            for (const row of json.entries) {
              let saved = entries.find((r) => r.id === row.id);
              if (saved) Object.assign(saved, row, { revision: saved.revision + 1 });
              else {
                saved = {
                  ...row,
                  id: 15,
                  user_id: 601,
                  candidate_id: 9,
                  user_name: "Synthetic Candidate",
                  year: json.year,
                  week_no: json.week_no,
                  project_name: "Candidate Portal",
                  status: "Draft",
                  source_type: "manual",
                  revision: 0,
                };
                entries.push(saved);
              }
              saved.total_hours = total(saved);
            }
            if (json.submit)
              entries.forEach((r) => {
                if (r.status === "Draft") {
                  r.status = "Pending";
                  r.submitted_at = "2026-11-13 09:00:00";
                }
              });
            body = {
              success: true,
              message: json.submit ? "Timesheet submitted for review." : "Weekly hours saved.",
            };
          } else if (route === "/teamflow/timesheets/weekly/review") {
            reviewed = true;
            entries
              .filter((r) => json.entry_ids.includes(r.id))
              .forEach((r) => (r.status = json.status));
            notices.push({
              id: 31,
              type: "timesheet_approved",
              title: "Timesheet approved",
              body: "Week 46 has been approved.",
              destination_url: "/dashboard/teamflow/timesheets?year=2026&week_no=46",
              is_read: 0,
              created_at: "2026-11-13 09:00:00",
            });
            body = { success: true, message: "Timesheet approved." };
          } else if (route === "/teamflow/timesheets/weekly/copy")
            body = { success: true, message: "Activities copied with zero hours." };
          else if (route === "/teamflow/projects/4/tasks")
            body = { success: true, data: [{ id: 7, summary: "Portal implementation" }] };
          else if (route === "/teamflow/projects/4/assign") {
            assigned = true;
            body = { success: true, message: "Assigned" };
          } else if (route === "/teamflow/projects/4")
            body = {
              success: true,
              data: {
                id: 4,
                name: "Candidate Portal",
                projectKey: "PORTAL",
                type: "Web application",
                description:
                  "Synthetic project for candidate work, task reviews and team discussions.",
                files: [],
                issues: [],
                teams: [],
                tasks: [],
                permissions: {},
              },
            };
          else if (route === "/teamflow/issues/7")
            body = {
              success: true,
              data: {
                id: 7,
                summary: "Portal implementation",
                description:
                  "Build a clear onboarding experience. Validate the application, make required fields easy to understand, and preserve progress between steps.",
                project: "4",
                project_name: "Candidate Portal",
                assignee_user_id: 601,
                status: "Open",
                priority: "High",
                issue_type: "Task",
                sprint: "Sprint 4",
                team: "Platform",
                created_at: "2026-11-13",
                files: [],
              },
            };
          else if (route === "/teamflow/issues")
            body = {
              success: true,
              data: [
                {
                  id: 7,
                  summary: "Portal implementation",
                  project: "4",
                  project_name: "Candidate Portal",
                  user_name: "Synthetic Candidate",
                  assignee_user_id: 601,
                  priority: "High",
                  status: "Open",
                  issue_type: "Task",
                  created_at: "2026-11-13",
                },
                {
                  id: 8,
                  summary: "Improve weekly review workflow",
                  project: "4",
                  project_name: "Candidate Portal",
                  user_name: "Synthetic Teammate",
                  priority: "Normal",
                  status: "In progress",
                  issue_type: "Improvement",
                },
                {
                  id: 9,
                  summary: "Accessible document upload states",
                  project: "4",
                  project_name: "Candidate Portal",
                  user_name: "Synthetic Candidate",
                  priority: "Low",
                  status: "Done",
                  issue_type: "Task",
                },
              ],
              total: 3,
              total_pages: 1,
              page: 1,
              scope: profile.user.position_id === 2 ? "ALL" : "OWN",
              permissions: { create: true, edit: true },
            };
          else if (url.pathname.endsWith("/chat/conversations") && request.method === "POST") {
            body = { success: true, data: { id: 88 } };
            status = 201;
          } else if (url.pathname.endsWith("/chat/conversations/88/messages")) {
            if (request.method === "POST") {
              messages.push({
                id: 90,
                sender_id: 601,
                sender_name: "Synthetic Candidate",
                body: json.body,
                status: "active",
                created_at: "2026-11-13 09:10:00",
              });
              body = { success: true, data: { id: 90 } };
              status = 201;
            } else body = { success: true, data: messages };
          } else if (url.pathname.endsWith("/chat/conversations/88/members"))
            body = {
              success: true,
              data: [
                { user_id: 601, nick_name: "Synthetic Candidate", role: "owner" },
                { user_id: 602, nick_name: "Synthetic Teammate", role: "member" },
              ],
            };
          else if (url.pathname.endsWith("/chat/notifications"))
            body = { success: true, data: notices, meta: { unread: notices.length } };
          await send("Fetch.fulfillRequest", {
            requestId,
            responseCode: status,
            responseHeaders: headers,
            body: Buffer.from(JSON.stringify(body)).toString("base64"),
          });
        })().catch((error) => errors.push(error.message));
    });
    const run = async (expression) => {
      const r = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
      return r.result?.value;
    };
    const wait = async (expression) => {
      for (let i = 0; i < 120; i++) {
        if (await run(expression)) return;
        await new Promise((r) => setTimeout(r, 200));
      }
      throw Error("Wait failed: " + expression);
    };
    const click = async (text, scope = "body") => {
      await wait(
        `Array.from(document.querySelectorAll(${JSON.stringify(scope + " button")})).some(b=>b.textContent.trim()===${JSON.stringify(text)}&&!b.disabled)`
      );
      assert(
        await run(
          `(()=>{const b=Array.from(document.querySelectorAll(${JSON.stringify(scope + " button")})).find(b=>b.textContent.trim()===${JSON.stringify(text)}&&!b.disabled);if(!b)return false;b.click();return true;})()`
        ),
        "Missing enabled button " + text
      );
    };
    const input = async (selector, value, type = "input") =>
      run(
        `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(${type === "select" ? "HTMLSelectElement" : type === "textarea" ? "HTMLTextAreaElement" : "HTMLInputElement"}.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(${JSON.stringify(type === "select" ? "change" : "input")},{bubbles:true}));})()`
      );
    const capture = async (name) => {
      await run(
        "Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))"
      );
      const img = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(out, name + ".png"), Buffer.from(img.data, "base64"));
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: "*", resourceType: "XHR" },
        { urlPattern: "*", resourceType: "Fetch" },
      ],
    });
    await send("Network.setCookie", {
      name: "jwtToken",
      value:
        "fixture." +
        Buffer.from(
          JSON.stringify({ user_id: 601, exp: Math.floor(Date.now() / 1000) + 3600 })
        ).toString("base64url") +
        ".signature",
      url: "http://127.0.0.1:4194",
    });
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", {
      url: "http://127.0.0.1:4194/dashboard/teamflow/timesheets?year=2026&week_no=46",
    });
    await wait("!!document.querySelector('.tf-hours-table input')");
    assert(
      await run(
        "document.body.textContent.includes('Implemented the candidate portal and approval workflow')"
      )
    );
    await capture("weekly-candidate-desktop");
    await input(".tf-hours-table input", "7.25");
    await input(".tf-hours-reason input", "Non-billable break excluded");
    await click("Save hours", ".tf-weekly");
    await wait("document.body.textContent.includes('Weekly hours saved.')");
    assert.equal(Number(entries[0].mon_hours), 7.25);
    assert.equal(sentWeek.entries[0].adjustment_reason, "Non-billable break excluded");
    await click("Add work entry", ".tf-weekly");
    await wait("!!document.querySelector('.teamflow-modal form')");
    await input(".teamflow-modal select:nth-of-type(1)", "project", "select");
    await run(
      "(()=>{const selects=document.querySelectorAll('.teamflow-modal select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(selects[1],'4');selects[1].dispatchEvent(new Event('change',{bubbles:true}));})()"
    );
    await wait("document.querySelectorAll('.teamflow-modal select')[2].options.length>1");
    await run(
      "(()=>{const task=document.querySelectorAll('.teamflow-modal select')[2];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(task,'7');task.dispatchEvent(new Event('change',{bubbles:true}));})()"
    );
    await input(
      ".teamflow-modal textarea",
      "Completed task implementation and testing",
      "textarea"
    );
    await capture("weekly-entry-modal");
    await click("Add entry", ".teamflow-modal");
    await wait("!document.querySelector('.teamflow-modal')");
    assert.equal(entries.length, 2);
    await click("Submit timesheet", ".tf-weekly");
    await wait("document.body.textContent.includes('Timesheet submitted for review.')");
    assert(entries.every((r) => r.status === "Pending"));
    assert(
      await run(
        "Array.from(document.querySelectorAll('.tf-hours-table input')).every(e=>e.disabled)"
      )
    );
    await click("Export CSV", ".tf-weekly");
    let csv;
    for (let i = 0; i < 80; i++) {
      csv = fs.readdirSync(downloads).find((f) => f.endsWith(".csv"));
      if (csv) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(csv);
    assert(fs.readFileSync(path.join(downloads, csv), "utf8").includes("Daily work (automatic)"));
    profile.user = { ...profile.user, position_id: 2, is_teamflow_candidate: false };
    await send("Page.navigate", {
      url: "http://127.0.0.1:4194/dashboard/teamflow/timesheets?year=2026&week_no=46",
    });
    await wait(
      "!!document.querySelector('[aria-label=\"Approve Synthetic Candidate timesheet\"]')"
    );
    await capture("weekly-admin-review");
    await run(
      "document.querySelector('[aria-label=\"Approve Synthetic Candidate timesheet\"]').click()"
    );
    await wait("!!document.querySelector('.teamflow-modal form')");
    await input(".teamflow-modal textarea", "Weekly work reviewed", "textarea");
    await click("Approve timesheet", ".teamflow-modal");
    await wait("document.body.textContent.includes('Timesheet approved.')");
    assert(reviewed);
    assert(entries.every((r) => r.status === "Approved"));
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/projects/4" });
    await wait("!!document.querySelector('.tf-project-navigation')");
    await capture("project-workspace");
    await click("Files", ".tf-project-navigation");
    await wait(
      "document.querySelector('.tf-project-view').textContent.includes('Project files & documents')"
    );
    await click("Issues", ".tf-project-navigation");
    await wait("document.querySelectorAll('.tf-project-view .tf-issue-card').length===3");
    await capture("project-issues");
    await click("Overview", ".tf-project-navigation");
    await click("Assign candidates", ".tf-project-view");
    await wait("!!document.querySelector('.teamflow-modal input[type=checkbox]')");
    await run("document.querySelectorAll('.teamflow-modal input[type=checkbox]')[1].click()");
    await click("Assign & notify", ".teamflow-modal");
    await wait("!document.querySelector('.teamflow-modal')");
    assert(assigned);
    profile.user = { ...profile.user, position_id: 9, is_teamflow_candidate: true };
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/projects/4" });
    await wait("!!document.querySelector('.embedded-discussion-toggle')");
    await click("Start discussion", ".embedded-discussion");
    await wait(
      "document.querySelector('.embedded-discussion-members').textContent.includes('Synthetic Teammate')"
    );
    await input(".embedded-discussion form input", "Discussing the project with its assigned team");
    await run("document.querySelector('.embedded-discussion form button').click()");
    await wait(
      "document.querySelector('.embedded-discussion-messages').textContent.includes('Discussing the project')"
    );
    await capture("project-discussion");
    await send("Page.navigate", {
      url: "http://127.0.0.1:4194/dashboard/teamflow/timesheets?year=2026&week_no=46",
    });
    await wait("!!document.querySelector('.tf-hours-table')");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await run("localStorage.setItem('e2e-theme','dark');location.reload()");
    await wait("!!document.querySelector('.tf-weekly.tf-dark')");
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile timesheet overflow"
    );
    await capture("weekly-mobile-dark");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await run("localStorage.setItem('e2e-theme','light')");
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/my-profile" });
    await wait("!!document.querySelector('.tf-profile-workday .tf-clock-toggle')");
    assert(
      await run("document.querySelector('.tf-profile-hero').textContent.includes('TF-C-0009')")
    );
    await capture("candidate-profile-desktop");
    await run("document.querySelector('[aria-label=\"View candidate ID card\"]').click()");
    await wait("!!document.querySelector('.candidate-id-dialog .id-card-qr img')");
    assert(
      await run(
        "document.querySelector('.candidate-id-dialog').textContent.includes('Candidate ID Card')&&document.querySelector('.tf-id-initials').textContent==='SC'"
      )
    );
    await capture("candidate-id-card");
    await click("Download PDF", ".candidate-id-dialog");
    await wait("!document.querySelector('.candidate-id-dialog button:disabled')");
    let pdf;
    for (let i = 0; i < 80; i++) {
      pdf = fs.readdirSync(downloads).find((f) => f.endsWith(".pdf"));
      if (pdf) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(pdf, "Candidate ID PDF not downloaded");
    assert(fs.readFileSync(path.join(downloads, pdf)).subarray(0, 4).toString() === "%PDF");
    await run("document.querySelector('[aria-label=\"Close ID card\"]').click()");
    await run("document.querySelector('[aria-label=\"Add profile photo\"]').click()");
    await wait("!!document.querySelector('.tf-portrait-editor input[type=file]')");
    portraitBase64 = await run(
      `(async()=>{const c=document.createElement('canvas');c.width=400;c.height=600;const ctx=c.getContext('2d');ctx.fillStyle='#dde7ff';ctx.fillRect(0,0,400,600);ctx.fillStyle='#7756d8';ctx.beginPath();ctx.arc(200,200,95,0,Math.PI*2);ctx.fill();ctx.fillStyle='#38597f';ctx.fillRect(75,330,250,270);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg'));const dt=new DataTransfer();dt.items.add(new File([blob],'synthetic-portrait.jpg',{type:'image/jpeg'}));const input=document.querySelector('.tf-portrait-editor input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));return c.toDataURL('image/jpeg').split(',')[1];})()`
    );
    await wait("document.querySelectorAll('.tf-portrait-editor input[type=range]').length===3");
    await capture("candidate-photo-editor");
    await click("Fill frame", ".tf-portrait-editor");
    await input(".tf-portrait-editor input[type=range]", "1.3");
    await click("Fit whole photo", ".tf-portrait-editor");
    await click("Save photo", ".tf-portrait-editor");
    await wait(
      "!document.querySelector('.tf-portrait-editor')&&!!document.querySelector('.tf-reference-avatar img')"
    );
    assert(candidatePhotoSaved);
    assert(
      await run(
        "getComputedStyle(document.querySelector('.tf-reference-avatar img')).objectFit==='contain'"
      )
    );
    await click("Attendance", ".tf-profile-tabs");
    await wait("!!document.querySelector('.tf-calendar-grid')");
    await capture("candidate-attendance-desktop");
    await click("Personal", ".tf-profile-tabs");
    await click("Edit / Add details", ".tf-profile-section");
    await wait("!!document.querySelector('.tf-profile-section textarea')");
    await click("Cancel", ".tf-profile-section");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile profile overflow"
    );
    await capture("candidate-profile-mobile");
    await run("localStorage.setItem('e2e-theme','dark');location.reload()");
    await wait("!!document.querySelector('.tf-profile.tf-dark')");
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile dark profile overflow"
    );
    await capture("candidate-profile-mobile-dark");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await run("localStorage.setItem('e2e-theme','light')");
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/projects" });
    await wait("document.querySelectorAll('.tf-project-card').length===3");
    await capture("projects-desktop");
    await click("List", ".tf-view-toggle");
    await wait("!!document.querySelector('tbody .tf-project-mark')");
    await click("Cards", ".tf-view-toggle");
    await wait("!!document.querySelector('.tf-project-card')");
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    assert(
      await run(
        "getComputedStyle(document.querySelector('.tf-project-card')).animationName==='none'"
      )
    );
    await send("Emulation.setEmulatedMedia", { features: [] });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile project cards overflow"
    );
    await capture("projects-mobile");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/issues" });
    await wait("document.querySelectorAll('.tf-issue-card').length===3");
    await capture("issues-board");
    await run("document.querySelector('[aria-label=\"View issue 7\"]').click()");
    await wait("!!document.querySelector('.tf-issue-detail')");
    assert(
      await run(
        "document.querySelector('.tf-issue-detail').textContent.includes('preserve progress between steps')"
      )
    );
    assert(
      await run(
        "location.pathname==='/dashboard/teamflow/issues/7'&&!document.querySelector('[role=dialog]')"
      )
    );
    await capture("issue-detail");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile issue page overflow"
    );
    await capture("issue-page-mobile");
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/issues" });
    await wait("document.querySelectorAll('.tf-issue-card').length===3");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile issue board overflow"
    );
    await capture("issues-mobile");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: "http://127.0.0.1:4194/dashboard/teamflow/reports" });
    await wait("document.querySelector('tbody')?.textContent.includes('Completed the candidate')");
    await capture("reports-desktop");
    assert.equal(errors.length, 0, errors.join("\n"));
    const result = {
      success: true,
      project_gallery_and_list: true,
      issue_board_and_details: true,
      dedicated_issue_page: true,
      issue_page_mobile_fit: true,
      candidate_id_pdf: true,
      candidate_photo_fit_editor: true,
      initials_fallback: true,
      reduced_motion: true,
      candidate_profile_layout: true,
      profile_edit_cancel: true,
      profile_attendance_calendar: true,
      profile_mobile_and_dark_fit: true,
      project_icons: true,
      reports_page: true,
      weekly_grid_and_daily_progress: true,
      editable_hours_with_reason: true,
      project_task_entry: true,
      submission_locks_hours: true,
      week_csv_download: true,
      admin_approval: true,
      project_assignment: true,
      project_discussion_message: true,
      mobile_dark_fit: true,
      runtime_errors: errors,
    };
    fs.writeFileSync(path.join(out, "results.json"), JSON.stringify(result, null, 2));
    console.log(
      "Project gallery, issue board, candidate ID PDF, portrait editor and workplace browser checks passed."
    );
  } finally {
    if (ws) ws.close();
    chrome.kill();
    server.close();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
  server.close();
});
