/* Local production-build browser checks using synthetic data and intercepted API requests. */
const fs = require("fs"),
  path = require("path"),
  http = require("http"),
  { spawn } = require("child_process"),
  WebSocket = require("ws"),
  assert = require("assert/strict");
const root = process.cwd(),
  out = path.join(root, ".server-audit/chat-workplace-browser");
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
const sqlDate = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} 10:15:00`;
};
let chatMessages = [
  {
    id: 1,
    sender_id: 602,
    sender_name: "Alex Morgan",
    body: "The project brief is ready. Please review the scope before our planning session.",
    created_at: sqlDate(-4),
    status: "active",
  },
  {
    id: 2,
    sender_id: 601,
    sender_name: "Synthetic Candidate",
    body: "Reviewed the brief and added a few questions about the timeline.",
    created_at: sqlDate(-1),
    status: "active",
    recipient_count: 1,
    delivered_count: 1,
    read_count: 1,
  },
  {
    id: 3,
    sender_id: 602,
    sender_name: "Alex Morgan",
    body: "Thanks! We can go through the details together today. The updated designs are ready too.",
    created_at: sqlDate(0),
    status: "active",
  },
];
(async () => {
  await new Promise((r) => server.listen(4195, "127.0.0.1", r));
  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--remote-debugging-port=9365",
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
        tabs = await (await fetch("http://127.0.0.1:9365/json")).json();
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
      { name: "Access-Control-Allow-Origin", value: "http://127.0.0.1:4195" },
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
          if (url.pathname.endsWith("/chat/conversations"))
            body = {
              success: true,
              data: [
                {
                  id: 77,
                  name: "Alex Morgan",
                  type: "direct",
                  role: "member",
                  last_message: chatMessages[chatMessages.length - 1].body,
                  last_message_at: sqlDate(0),
                  unread_count: 0,
                },
                {
                  id: 78,
                  name: "Delivery team",
                  type: "group",
                  role: "owner",
                  last_message: "Planning notes are ready",
                  last_message_at: sqlDate(-1),
                  unread_count: 3,
                },
              ],
            };
          else if (url.pathname.endsWith("/chat/conversations/77/messages")) {
            if (request.method === "POST") {
              chatMessages.push({
                id: chatMessages.length + 1,
                sender_id: 601,
                sender_name: "Synthetic Candidate",
                body: json.body,
                reply_body: json.reply_to_id
                  ? chatMessages.find((m) => m.id === json.reply_to_id)?.body
                  : null,
                created_at: sqlDate(0),
                status: "active",
                recipient_count: 1,
                delivered_count: 0,
                read_count: 0,
              });
              body = { success: true, data: { id: chatMessages.length } };
            } else body = { success: true, data: chatMessages };
          } else if (url.pathname.endsWith("/chat/conversations/77/members"))
            body = {
              success: true,
              data: [
                {
                  user_id: 601,
                  nick_name: "Synthetic Candidate",
                  role: "member",
                  position_name: "Candidate",
                },
                {
                  user_id: 602,
                  nick_name: "Alex Morgan",
                  role: "owner",
                  position_name: "Project lead",
                },
              ],
            };
          else if (url.pathname.endsWith("/auth/me")) body = profile;
          else if (url.pathname.endsWith("/chat/notifications"))
            body = { success: true, data: [], meta: { unread: 0 } };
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
      url: "http://127.0.0.1:4195",
    });
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Page.navigate", { url: "http://127.0.0.1:4195/dashboard/chat?conversation=77" });
    await wait("document.querySelectorAll('.chat-message').length===3");
    const dates = await run(
      "[...document.querySelectorAll('.chat-date-separator')].map(e=>e.textContent)"
    );
    assert.equal(dates.length, 3);
    assert.deepEqual(dates.slice(-2), ["Yesterday", "Today"]);
    assert(!["Today", "Yesterday"].includes(dates[0]));
    assert(
      await run(
        "[...document.querySelectorAll('.chat-message time')].every(e=>e.dateTime&&e.title)"
      )
    );
    await capture("chat-desktop-dates");
    await run("document.querySelector('[aria-label=\"Search messages\"]').click()");
    await input('[aria-label="Search this conversation"]', "updated designs");
    await wait("document.querySelectorAll('.chat-message').length===1");
    await capture("chat-search");
    await run("document.querySelector('[aria-label=\"Close message search\"]').click()");
    await wait("document.querySelectorAll('.chat-message').length===3");
    await run("document.querySelector('.chat-message [aria-label=\"Message options\"]').click()");
    await click("Reply", ".chat-options");
    await wait("!!document.querySelector('.chat-reply-bar')");
    await input(".chat-composer textarea", "Thanks, I will bring the review notes.", "textarea");
    await run("document.querySelector('.chat-composer').requestSubmit()");
    await wait("document.querySelectorAll('.chat-message').length===4");
    assert(chatMessages[3].reply_body);
    assert(chatMessages[3].body.includes("review notes"));
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await run("document.documentElement.scrollWidth<=window.innerWidth+2"),
      "Mobile page overflow"
    );
    assert(
      await run(
        "document.querySelector('.chat-window').scrollWidth<=document.querySelector('.chat-window').clientWidth+2"
      ),
      "Mobile chat overflow"
    );
    await wait(
      "document.querySelector('.chat-composer').getBoundingClientRect().bottom<=innerHeight-60"
    );
    await input(".chat-composer textarea", "Mobile draft check", "textarea");
    await wait("!document.querySelector('.chat-send-button').disabled");
    assert(
      await run(
        "(()=>{const button=document.querySelector('.chat-send-button'),rect=button.getBoundingClientRect();return button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));})()"
      ),
      "Mobile send button is covered"
    );
    await input(".chat-composer textarea", "", "textarea");
    await capture("chat-mobile");
    await run("localStorage.setItem('e2e-theme','dark');location.reload()");
    await wait(
      "!!document.querySelector('.e2e-dark .chat-shell')&&document.querySelectorAll('.chat-message').length===4"
    );
    await capture("chat-mobile-dark");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await capture("chat-desktop-dark");
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    assert(
      await run(
        "getComputedStyle(document.querySelector('.chat-send-button')).transitionDuration==='0s'"
      )
    );
    assert.equal(errors.length, 0, errors.join("\n"));
    fs.writeFileSync(
      path.join(out, "results.json"),
      JSON.stringify(
        {
          success: true,
          date_labels: dates,
          message_timestamp_tooltips: true,
          message_search: true,
          reply_and_send: true,
          mobile_fit: true,
          mobile_composer_visible: true,
          mobile_send_button_uncovered: true,
          dark_mode: true,
          reduced_motion: true,
          runtime_errors: errors,
        },
        null,
        2
      )
    );
    console.log(
      "Chat dates, search, reply/send, mobile, dark mode and reduced-motion browser checks passed."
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
