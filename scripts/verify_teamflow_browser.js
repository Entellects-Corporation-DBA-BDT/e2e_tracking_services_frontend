/* Optional local production-build checks; synthetic accounts and intercepted APIs only. */
const fs = require("fs"),
  path = require("path"),
  http = require("http"),
  { spawn } = require("child_process"),
  WebSocket = require("ws"),
  assert = require("assert/strict"),
  ExcelJS = require("exceljs");
const root = process.cwd(),
  out = path.join(root, ".server-audit/teamflow-browser");
fs.mkdirSync(out, { recursive: true });
const downloads = path.join(out, "downloads-" + Date.now());
fs.mkdirSync(downloads);
const server = http.createServer((req, res) => {
  const route = new URL(req.url, "http://local").pathname;
  let file = path.resolve(root, "build", "." + decodeURIComponent(route));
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
          : file.endsWith(".svg")
            ? "image/svg+xml"
            : file.endsWith(".png")
              ? "image/png"
              : "text/html"
  );
  fs.createReadStream(file).pipe(res);
});
const sections = ["projects", "issues", "timesheets", "reports", "attendance"];
const profile = {
  user: {
    id: 601,
    nick_name: "synthetic@example.test",
    email: "synthetic@example.test",
    position_id: 8,
    is_teamflow_candidate: true,
    teamflow_candidate_id: 1,
  },
  resources: [
    {
      id: 1,
      resource: "profile",
      resource_name: "profile",
      display_name: "My Profile",
      resource_type: "PAGE",
      component_key: "profile",
      route: "/dashboard/my-profile",
      permissions: { view: true, edit: true, upload: true, download: true },
      scope: "OWN",
    },
    ...sections.map((s, i) => ({
      id: i + 2,
      resource: "teamflow_" + s,
      resource_name: "teamflow_" + s,
      display_name: s,
      resource_type: "PAGE",
      component_key: "teamflow-" + s,
      route: "/dashboard/teamflow/" + s,
      permissions: {
        view: true,
        create: s !== "projects",
        edit: true,
        export: true,
        upload: true,
        download: true,
      },
      scope: "OWN",
    })),
  ],
};
let entries = [
    {
      id: 101,
      user_id: 601,
      user_name: "Synthetic Candidate",
      year: 2026,
      week_no: 46,
      project_id: 4,
      project_name: "Synthetic project",
      task_name: "Integration review",
      status: "Draft",
      total_hours: 8,
      mon_hours: 8,
    },
  ],
  candidate = {
    id: 1,
    user_id: 601,
    candidate_code: "TF-C-0001",
    username: "synthetic@example.test",
    firstname: "Synthetic",
    lastname: "Candidate",
    contact_info: "1234567890",
    current_address: "Synthetic address",
    profile: { personal_email: "synthetic@example.test" },
    collection: {
      schema_version: 2,
      education: [],
      employment: [],
      certifications: [],
      documents: [],
      references: [],
      siblings: [],
      declaration: { accepted: false },
    },
  };
let savedPayload = null,
  exported = false;
let workSession = null,
  completedWork = null,
  clockSubmissions = 0;
const attendanceFixture = (month) => {
  const sample = {
    id: 401,
    login_time: month + "-12 09:00:00",
    logout_time: month + "-12 17:30:00",
    project_name: "Synthetic project",
    module_name: "Feature review",
    working_on: "Review candidate workflows",
    worked_on: "Completed review and testing",
    blockers: "Follow-up tomorrow",
    progress_percent: 80,
    duration_seconds: 30600,
    clock_source: "profile",
  };
  const sessions = [
      sample,
      ...(workSession ? [workSession] : []),
      ...(completedWork ? [completedWork] : []),
    ],
    count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate(),
    days = Array.from({ length: count }, (_, i) => {
      const date = month + "-" + String(i + 1).padStart(2, "0"),
        rows = sessions.filter((s) => s.login_time.slice(0, 10) === date);
      return {
        date,
        hours: rows.reduce((n, s) => n + s.duration_seconds / 3600, 0),
        status: rows.some((s) => !s.logout_time) ? "Working" : rows.length ? "Present" : "No entry",
        session_ids: rows.map((s) => s.id),
      };
    });
  return {
    month,
    days,
    sessions,
    open_session: workSession,
    can_clock: true,
    current_time: new Date().toISOString(),
    summary: {
      days_worked: days.filter((d) => d.hours).length,
      total_hours: sessions.reduce((n, s) => n + s.duration_seconds / 3600, 0),
      completed_sessions: sessions.filter((s) => s.logout_time).length,
      holidays: 1,
    },
    timesheets: completedWork
      ? [{ id: 202, week_no: 46, year: 2026, total_hours: 1, status: "Draft" }]
      : [],
  };
};
(async () => {
  await new Promise((r) => server.listen(4191, "127.0.0.1", r));
  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--remote-debugging-port=9361",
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
        tabs = await (await fetch("http://127.0.0.1:9361/json")).json();
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    if (!tabs) throw Error("Chrome did not start");
    ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
    await new Promise((r) => ws.on("open", r));
    let serial = 0;
    const pending = new Map(),
      errors = [];
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++serial;
        const timer = setTimeout(() => {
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
          const { request, requestId } = m.params,
            url = new URL(request.url);
          let body = { success: true, data: [] };
          const idx = url.pathname.indexOf("/teamflow/"),
            route = idx >= 0 ? url.pathname.slice(idx) : "";
          if (url.pathname.endsWith("/auth/me")) body = profile;
          else if (route === "/teamflow/options")
            body = {
              success: true,
              data: {
                users: [
                  { user_id: 601, name: "Synthetic Candidate", username: "synthetic@example.test" },
                ],
                projects: [{ id: 4, name: "Synthetic project" }],
              },
            };
          else if (route === "/teamflow/profile") {
            if (request.method === "POST") {
              const match = (request.postData || "").match(/name="payload"\r?\n\r?\n([^\r\n]*)/);
              if (match) candidate = { ...candidate, ...JSON.parse(match[1]) };
            }
            body = { success: true, data: candidate, can_edit: true, can_manage: false };
          } else if (route === "/teamflow/candidates/1/profile")
            body = { success: true, data: candidate, can_edit: true, can_manage: true };
          else if (route === "/teamflow/candidates")
            body = {
              success: true,
              data: [
                {
                  ...candidate,
                  legal_name: "Synthetic Candidate",
                  account_status: "Active",
                  source_user_id: 7,
                },
              ],
              total: 1,
              total_pages: 1,
              page: 1,
              scope: "ALL",
              permissions: {
                view: true,
                create: true,
                edit: true,
                export: true,
                upload: true,
                download: true,
              },
            };
          else if (route === "/teamflow/attendance/insights")
            body = { success: true, data: attendanceFixture(url.searchParams.get("month")) };
          else if (route === "/teamflow/attendance/clock" && request.method === "POST") {
            const value = JSON.parse(request.postData);
            clockSubmissions++;
            if (value.action === "in")
              workSession = {
                ...value,
                id: 402,
                login_time:
                  new Intl.DateTimeFormat("en-CA", {
                    timeZone: "America/New_York",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                  }).format(new Date()) + " 10:00:00",
                logout_time: null,
                project_name: "Synthetic project",
                duration_seconds: 3600,
                clock_source: "profile",
              };
            else {
              completedWork = {
                ...workSession,
                ...value,
                logout_time: workSession.login_time.slice(0, 10) + " 11:00:00",
              };
              workSession = null;
              entries.push({
                ...entries[0],
                id: 202,
                source_type: "attendance",
                task_name: "Daily work (automatic)",
                total_hours: 1,
                mon_hours: 1,
              });
            }
            body = { success: true, message: "Work saved" };
          } else if (route === "/teamflow/attendance/work" && request.method === "POST") {
            workSession = { ...workSession, ...JSON.parse(request.postData) };
            body = { success: true };
          } else if (route.includes("/attendance/presence"))
            body = {
              success: true,
              data: {
                record: null,
                current_time: new Date().toISOString(),
                work_date: "2026-11-12",
                schedule: {},
              },
            };
          else if (route.startsWith("/teamflow/timesheets")) {
            if (request.method === "POST") {
              const match = (request.postData || "").match(/name="payload"\r?\n\r?\n([^\r\n]*)/);
              assert(match, "Multipart payload missing");
              savedPayload = JSON.parse(match[1]);
              entries = [
                { ...entries[0], ...savedPayload, total_hours: Number(savedPayload.mon_hours) },
              ];
              body = { success: true, message: "Saved" };
            } else if (route === "/teamflow/timesheets/101")
              body = {
                success: true,
                data: {
                  ...entries[0],
                  files: [{ id: 901, original_name: "Legacy supporting file.pdf", missing: 1 }],
                  permissions: {},
                },
              };
            else {
              exported = route.endsWith("/export") || exported;
              body = {
                success: true,
                data: entries,
                total: 12,
                total_pages: 2,
                page: Number(url.searchParams.get("page") || 1),
                scope: "OWN",
                permissions: {
                  create: true,
                  edit: true,
                  delete: true,
                  export: true,
                  upload: true,
                  download: true,
                },
              };
              if (route.endsWith("/export")) body.total = entries.length;
            }
          } else if (route)
            body = {
              success: true,
              data: [],
              total: 0,
              total_pages: 1,
              page: 1,
              my_session: null,
              scope: "OWN",
              permissions: { create: true, edit: true, export: true },
            };
          await send("Fetch.fulfillRequest", {
            requestId,
            responseCode: 200,
            responseHeaders: [
              { name: "Content-Type", value: "application/json" },
              { name: "Access-Control-Allow-Origin", value: "http://127.0.0.1:4191" },
              { name: "Access-Control-Allow-Headers", value: "Authorization, Content-Type" },
              { name: "Access-Control-Allow-Methods", value: "GET, POST, DELETE, OPTIONS" },
            ],
            body: Buffer.from(request.method === "OPTIONS" ? "" : JSON.stringify(body)).toString(
              "base64"
            ),
          });
        })().catch((e) => errors.push(e.message));
    });
    const run = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
      return result.result?.value;
    };
    const wait = async (expression) => {
      for (let i = 0; i < 100; i++) {
        if (await run(expression)) return;
        await new Promise((r) => setTimeout(r, 200));
      }
      throw Error("Wait failed: " + expression);
    };
    const click = async (text, scope = "body") => {
      assert(
        await run(
          `(()=>{const b=Array.from(document.querySelectorAll(${JSON.stringify(scope + " button")})).find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)return false;b.click();return true;})()`
        ),
        "Missing button " + text
      );
    };
    const input = async (selector, value, tag = "input") =>
      run(
        `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(${tag === "select" ? "HTMLSelectElement" : tag === "textarea" ? "HTMLTextAreaElement" : "HTMLInputElement"}.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(${JSON.stringify(tag === "select" ? "change" : "input")},{bubbles:true}));})()`
      );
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
      url: "http://127.0.0.1:4191",
    });
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: "http://127.0.0.1:4191/dashboard/teamflow/timesheets" });
    await wait("!!document.querySelector('.teamflow-page tbody tr button')");
    assert(
      await run("!!document.querySelector('[data-resource=teamflow_timesheets]')"),
      "Sidebar resource missing"
    );
    await run("document.querySelector('.teamflow-page tbody button').click()");
    await click("Edit", "[role=menu]");
    await wait("!!document.querySelector('.teamflow-modal form')");
    assert.equal(
      await run(
        "Array.from(document.querySelectorAll('.teamflow-modal label')).some(l=>l.textContent.startsWith('Candidate'))"
      ),
      false
    );
    await input('.teamflow-modal input[step=".25"]', "1.25");
    await click("Save record", ".teamflow-modal");
    await wait("!document.querySelector('.teamflow-modal')");
    assert.equal(Number(savedPayload.mon_hours), 1.25);
    assert.equal(Number(savedPayload.user_id), 601);
    await click("Next", ".teamflow-page");
    await wait("document.querySelector('.tf-pagination').textContent.includes('Page 2 of 2')");
    await click("Previous", ".teamflow-page");
    await wait("document.querySelector('.tf-pagination').textContent.includes('Page 1 of 2')");
    await run("document.querySelector('.teamflow-page tbody button').click()");
    await click("View", "[role=menu]");
    await wait("document.body.textContent.includes('Awaiting upload')");
    await run("document.querySelector('[aria-label=\"Close dialog\"]').click()");
    const capture = async (name) => {
      const image = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(out, name + ".png"), Buffer.from(image.data, "base64"));
    };
    await capture("timesheets-desktop");
    await click("Excel report", ".teamflow-page");
    let file;
    for (let i = 0; i < 100; i++) {
      file = fs.readdirSync(downloads).find((f) => f.endsWith(".xlsx"));
      if (file) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(file, "Excel download missing");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path.join(downloads, file));
    assert.equal(workbook.worksheets[0].getCell("A3").value, "Serial No.");
    assert.equal(workbook.worksheets[0].rowCount, 4);
    assert(exported);
    await send("Page.navigate", { url: "http://127.0.0.1:4191/dashboard/my-profile" });
    await wait("!!document.querySelector('.tf-profile')");
    await click("Edit / Add details", ".tf-profile");
    await input(".tf-profile textarea", "Updated current address", "textarea");
    await click("Save profile", ".tf-profile");
    await wait("document.body.textContent.includes('Candidate profile updated.')");
    assert.equal(candidate.current_address, "Updated current address");
    await capture("profile-desktop");
    await wait("!!document.querySelector('.tf-clock-toggle')");
    assert.equal(
      await run("!!document.querySelector('[data-resource=teamflow_attendance]')"),
      false,
      "Candidate should use attendance within their profile"
    );
    await run("document.querySelector('.tf-clock-toggle').click()");
    await wait("!!document.querySelector('.teamflow-modal form')");
    assert.equal(clockSubmissions, 0, "Switch must not clock in before work-plan submission");
    await input(".teamflow-modal select", "4", "select");
    await input('.teamflow-modal input[maxlength="100"]', "Candidate portal work");
    await input(".teamflow-modal textarea", "Implement and test the candidate profile", "textarea");
    await click("Save work plan & clock in", ".teamflow-modal");
    await wait("document.querySelector('.tf-clock-toggle')?.getAttribute('aria-checked')==='true'");
    assert.equal(workSession.module_name, "Candidate portal work");
    await click("Update work", ".tf-work-controls");
    await wait("!!document.querySelector('.teamflow-modal form')");
    await input(".teamflow-modal textarea", "Profile work in progress", "textarea");
    await input(".teamflow-modal input[type=number]", "50");
    await click("Save progress", ".teamflow-modal");
    await wait("!document.querySelector('.teamflow-modal')");
    assert.equal(Number(workSession.progress_percent), 50);
    await run("document.querySelector('.tf-clock-toggle').click()");
    await wait("!!document.querySelector('.teamflow-modal form')");
    await input(
      ".teamflow-modal textarea",
      "Completed profile and attendance verification",
      "textarea"
    );
    await input(".teamflow-modal input[type=number]", "100");
    await click("Save work & clock out", ".teamflow-modal");
    await wait(
      "document.querySelector('.tf-clock-toggle')?.getAttribute('aria-checked')==='false'"
    );
    assert.equal(clockSubmissions, 2);
    assert.equal(Number(completedWork.progress_percent), 100);
    await click("Attendance", ".tf-profile-tabs");
    await wait("!!document.querySelector('.tf-calendar-grid')");
    assert.equal(await run("document.querySelectorAll('.tf-calendar-day').length>=28"), true);
    await run("document.querySelector('.tf-calendar-day.present').click()");
    await wait(
      "document.querySelector('.tf-attendance-insights').textContent.includes('Work details')"
    );
    await capture("candidate-attendance-desktop");
    await send("Page.navigate", { url: "http://127.0.0.1:4191/dashboard/teamflow/attendance" });
    await wait(
      "location.pathname==='/dashboard/my-profile'&&location.search==='?tab=attendance'&&!!document.querySelector('.tf-calendar-grid')"
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await run("localStorage.setItem('e2e-theme','dark');location.reload()");
    await wait("!!document.querySelector('.tf-profile.tf-dark')");
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Profile causes horizontal page overflow"
    );
    await click("Attendance", ".tf-profile-tabs");
    await wait("!!document.querySelector('.tf-calendar-grid')");
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Attendance causes mobile overflow"
    );
    await capture("candidate-attendance-mobile-dark");
    await click("Education", ".tf-profile");
    await capture("profile-mobile-dark");
    profile.user = { ...profile.user, position_id: 2, is_teamflow_candidate: false };
    profile.resources.push(
      {
        id: 30,
        resource: "candidate_portal_admin",
        resource_name: "candidate_portal_admin",
        display_name: "Candidate Portal Management",
        resource_type: "PAGE",
        component_key: "candidate-access",
        route: "/dashboard/candidate-access",
        permissions: { view: true, manage: true },
        scope: "ALL",
      },
      {
        id: 31,
        resource: "teamflow_candidates",
        resource_name: "teamflow_candidates",
        display_name: "TeamFlow Candidates",
        resource_type: "PAGE",
        component_key: "teamflow-candidates",
        route: "/dashboard/teamflow/candidates",
        permissions: {
          view: true,
          create: true,
          edit: true,
          upload: true,
          download: true,
          export: true,
        },
        scope: "ALL",
      }
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: "http://127.0.0.1:4191/dashboard/candidate-access" });
    await wait(
      "location.pathname==='/dashboard/teamflow/candidates'&&!!document.querySelector('.teamflow-page tbody button')"
    );
    assert(
      await run("!!document.querySelector('[data-resource=candidate_portal_admin]')"),
      "Candidate Portal Management menu missing"
    );
    await capture("candidate-portal-management");
    await run("document.querySelector('.teamflow-page tbody button').click()");
    await click("View", "[role=menu]");
    await wait(
      "location.pathname==='/dashboard/teamflow/candidates/1/profile'&&!!document.querySelector('.tf-profile')"
    );
    assert(
      await run("document.querySelector('.tf-profile').textContent.includes('TF-C-0001')"),
      "Candidate profile did not open"
    );
    assert.equal(errors.length, 0, errors.join("\n"));
    fs.writeFileSync(
      path.join(out, "results.json"),
      JSON.stringify(
        {
          success: true,
          scoped_routes: true,
          fractional_hours_edit: true,
          pagination: true,
          missing_file_placeholder: true,
          excel_roundtrip: true,
          candidate_address_edit: true,
          mobile_dark_fit: true,
          legacy_candidate_portal_route: true,
          profile_work_switch_and_forms: true,
          daily_progress_update: true,
          profile_calendar: true,
          mobile_attendance_fit: true,
          admin_candidate_profile: true,
          runtime_errors: errors,
        },
        null,
        2
      )
    );
    console.log("TeamFlow production browser checks passed.");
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
