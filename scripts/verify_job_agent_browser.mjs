// Production-build checks. All API calls use synthetic fixtures; no resumes leave the machine.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { chromium } from "../automation/job-agent/node_modules/playwright/index.mjs";
const root = process.cwd(),
  out = path.join(root, ".server-audit/job-agent-browser");
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((req, res) => {
  let file = path.resolve(
    root,
    "build",
    "." + decodeURIComponent(new URL(req.url, "http://local").pathname)
  );
  if (file !== path.join(root, "build") && !file.startsWith(path.join(root, "build") + path.sep)) {
    res.writeHead(400);
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory())
    file = path.join(root, "build/index.html");
  res.setHeader(
    "Content-Type",
    file.endsWith(".js") || file.endsWith(".mjs")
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
  if (file.endsWith(".css") && process.env.JOB_AGENT_STUDIO_STYLE_PROBE === "true")
    return res.end(
      fs.readFileSync(file, "utf8") +
        "\n" +
        fs.readFileSync(path.join(root, "src/features/jobAgent/job-agent.css"), "utf8")
    );
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const profile = {
  user: {
    id: 601,
    nick_name: "Synthetic Recruiter",
    email: "recruiter@example.test",
    position: "Recruiter",
    position_id: 9,
  },
  resources: [
    ["profile", "My Profile", "/dashboard/my-profile", "profile"],
    ["recruiting", "Recruiting", "/dashboard/recruiting", "recruiting"],
    ["chat_notifications", "Notifications", "/dashboard/notifications", "chat-notifications"],
  ].map(([resource, display_name, route, component_key], i) => ({
    id: i + 1,
    resource,
    display_name,
    route,
    component_key,
    resource_type: "PAGE",
    permissions: { view: true, create: true, edit: true },
    scope: "OWN",
  })),
};
let activeRun = null,
  submittedInput = null,
  authRequests = 0,
  readAll = false;
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addCookies([{ name: "jwtToken", value: "synthetic-fixture-token", url: base }]);
await context.route("**/*", async (route) => {
  const req = route.request();
  if (!["xhr", "fetch"].includes(req.resourceType())) return route.continue();
  let url = new URL(req.url()),
    pathname = url.pathname;
  const json = (value, status = 200) =>
    route.fulfill({
      status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": base,
        "Access-Control-Allow-Headers": "Authorization,Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
        "Access-Control-Allow-Credentials": "true",
      },
      body: JSON.stringify(value),
    });
  if (req.method() === "OPTIONS") return json({});
  if (pathname.endsWith("/auth/me")) {
    authRequests++;
    return json(profile);
  }
  if (pathname.includes("/job-agent/status"))
    return json({ data: { workerReady: true, aiReady: true } });
  if (pathname.endsWith("/job-agent/runs") && req.method() === "GET")
    return json({
      data: activeRun
        ? [{ id: activeRun.id, candidateName: activeRun.candidate.name, state: activeRun.state }]
        : [],
    });
  if (pathname.endsWith("/job-agent/runs") && req.method() === "POST") {
    submittedInput = req.postDataJSON();
    activeRun = {
      ...submittedInput,
      id: "00000000-0000-4000-8000-000000000001",
      state: "searching",
      activeSourceIds: ["vaco"],
      jobs: [
        {
          id: "job1",
          matchedSkills: ["Java", "Spring Boot", "SQL"],
          title: "Senior Java Developer",
          company: "Synthetic Company",
          description:
            "About the role\nBuild Java Spring Boot and SQL applications.\nResponsibilities:\n- Collaborate with engineers\n- Maintain production systems\nRequirements:\n- Java, Spring Boot and SQL experience",
          location: "Remote, United States",
          sourceName: "Synthetic source",
          sourceId: "ledelsea",
          url: "https://www.ledelsea.com/careers/jobs/",
          submissionSupported: false,
        },
      ],
      applications: [
        { jobId: "job1", state: "prepared", eligible: true, resumeText: submittedInput.resumeText },
      ],
      sourceResults: [
        { sourceId: "ledelsea", state: "complete", message: "One synthetic listing verified." },
      ],
      updatedAt: new Date().toISOString(),
    };
    activeRun.jobs.push(
      ...Array.from({ length: 12 }, (_, i) => ({
        ...activeRun.jobs[0],
        id: "more-" + i,
        title: "Backend Engineer " + (i + 2),
        company: i % 2 ? "Northstar Systems" : "Harbor Technology",
      }))
    );
    return json({ data: activeRun }, 201);
  }
  if (pathname.endsWith("/prepare") && pathname.includes("/job-agent/runs/")) {
    activeRun.applications = [{ jobId: "job1", state: "preparing" }];
    return json({ data: activeRun }, 202);
  }
  if (pathname.endsWith("/delete") && pathname.includes("/job-agent/runs/")) {
    const id = activeRun.id;
    activeRun = null;
    return json({ data: { id, removed: true } });
  }
  if (pathname.includes("/job-agent/runs/")) return json({ data: activeRun });
  if (pathname.endsWith("/chat/notifications/read-all")) {
    readAll = true;
    return json({ success: true });
  }
  if (pathname.endsWith("/chat/notifications"))
    return json({
      data: [
        {
          id: 1,
          title: "Candidate review ready",
          body: "A synthetic application is ready for review.",
          type: "review",
          is_read: readAll ? 1 : 0,
          created_at: "2026-11-17 10:00:00",
          destination_url: "/dashboard/my-profile",
        },
      ],
      meta: { unread: readAll ? 0 : 1 },
    });
  if (pathname.endsWith("/employees/me"))
    return json({ message: "No employee linked to this synthetic account." }, 404);
  return json({ data: [], meta: { unread: 0 }, total: 0 });
});
const page = await context.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const screenshot = (name) =>
  page.screenshot({ path: path.join(out, name + ".png"), fullPage: true, animations: "disabled" });
const fits = () =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
try {
  await page.goto(base + "/ai-tools/job-agent");
  await page.getByRole("heading", { name: "Find the right role. Faster." }).waitFor();
  await page.getByRole("button", { name: "Try demo" }).click();
  await page.getByRole("heading", { name: "Try a candidate search" }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Submission disabled in demo" }).isDisabled(),
    true
  );
  await page.getByRole("searchbox", { name: "Search demo jobs" }).fill("New York");
  assert.equal(await page.locator(".ja-job").count(), 1);
  await screenshot("demo-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await fits(), true);
  await screenshot("demo-mobile");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Back to real search" }).click();
  await page.getByLabel("Upload candidate resume").setInputFiles({
    name: "resume.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Synthetic Candidate\nSenior Java Developer\ncandidate@example.test\nFive years building Java Spring Boot and SQL applications.\nExperienced in testing and engineering collaboration."
    ),
  });
  await page.getByText(/Resume read/).waitFor();
  await screenshot("desktop-setup");
  assert.equal(await fits(), true);
  await page.getByLabel(/Work authorization/).fill("Verified authorization supplied by candidate");
  await page.getByRole("combobox", { name: /^Sponsorship/ }).selectOption("not_required");
  await page.getByLabel(/I have this candidate/).check();
  await page.getByRole("button", { name: "Start agent" }).click();
  await page.getByRole("region", { name: "Discovered opportunities" }).waitFor();
  assert.equal(submittedInput.authorized, true);
  assert.equal(submittedInput.sourceIds.length, 26);
  assert.equal(submittedInput.candidate.email, "candidate@example.test");
  assert.equal("owner" in submittedInput, false);
  await page.getByRole("progressbar", { name: "Portals checked" }).waitFor();
  await screenshot("desktop-searching");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await fits(), true);
  await screenshot("mobile-searching");
  await page.setViewportSize({ width: 1440, height: 1000 });
  activeRun.state = "ready";
  activeRun.activeSourceIds = [];
  await page.getByRole("button", { name: /Remove run for/ }).waitFor();
  await page.waitForFunction(() => !document.querySelector(".ja-run-remove")?.disabled);
  await page.getByRole("button", { name: "List view", exact: true }).click();
  assert.equal(await page.locator(".ja-list-view").count(), 1);
  await screenshot("desktop-list");
  await page.getByRole("button", { name: "Grid view", exact: true }).click();
  assert.equal(await page.locator(".ja-job").count(), 3);
  await page.getByRole("button", { name: "Next results page" }).click();
  assert.equal(
    await page.getByRole("button", { name: "Results page 2" }).getAttribute("aria-current"),
    "page"
  );
  await screenshot("desktop-page-two");
  await page.getByRole("button", { name: "Results page 1" }).click();
  assert.equal(
    await page
      .locator(".ai-tools-content")
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
    true,
    "Desktop results should fit the application viewport"
  );
  assert.equal(
    await page
      .locator(".ja-workspace")
      .evaluate(
        (el) =>
          el.scrollTop === 0 &&
          el.querySelector(".ja-results-toolbar").getBoundingClientRect().top >=
            el.getBoundingClientRect().top
      ),
    true,
    "Results toolbar must stay visible after paging"
  );
  await screenshot("desktop-jobs");
  await page.getByRole("button", { name: /Senior Java Developer/ }).click();
  await page.getByRole("dialog", { name: "Job opportunity details" }).waitFor();
  assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
  assert.equal(await page.getByRole("button", { name: "Submit through agent" }).isDisabled(), true);
  assert.equal(
    await page.getByRole("heading", { name: "Responsibilities", exact: true }).count(),
    1
  );
  await screenshot("desktop-detail");
  await page.getByRole("button", { name: "Prepare matching resume", exact: true }).click();
  await page.getByText("Creating your tailored resume", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Preparing resume...", exact: true }).isDisabled(),
    true
  );
  await screenshot("desktop-resume-preparing");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Job opportunity details" }).waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /Senior Java Developer/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await fits(), true);
  await screenshot("mobile-detail");
  await page.evaluate(() => {
    localStorage.setItem("e2e-theme", "dark");
    location.reload();
  });
  await page.locator(".ai-tools-dark .job-agent").waitFor();
  await page.getByRole("region", { name: "Discovered opportunities" }).waitFor();
  assert.equal(await fits(), true);
  await screenshot("mobile-dark");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator(".ja-job")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none"
  );
  await page.getByRole("button", { name: /Remove run for/ }).click();
  await page.getByRole("alertdialog").waitFor();
  await screenshot("remove-run-confirmation");
  await page.getByRole("button", { name: "Keep run", exact: true }).click();
  await page.getByRole("button", { name: /Remove run for/ }).click();
  await page.getByRole("button", { name: "Remove run", exact: true }).click();
  await page.getByText("Run removed from your workspace.").waitFor();
  assert.equal(activeRun, null);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base + "/dashboard/notifications");
  await page.getByText("Candidate review ready").waitFor();
  await screenshot("notifications-desktop");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await page.getByRole("status").filter({ hasText: "All notifications marked as read." }).waitFor();
  assert.equal(readAll, true);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await fits(), true);
  await screenshot("notifications-mobile");
  authRequests = 0;
  await page.goto(base + "/");
  await page.waitForURL(/\/dashboard\/my-profile/);
  await page.getByRole("button", { name: "Reload profile" }).waitFor();
  assert.equal(authRequests, 1);
  const guest = await browser.newContext();
  await guest.route("**/*", async (route) =>
    ["xhr", "fetch"].includes(route.request().resourceType())
      ? route.fulfill({ status: 200, contentType: "application/json", body: '{"data":[]}' })
      : route.continue()
  );
  const guestPage = await guest.newPage();
  await guestPage.goto(base + "/ai-tools/job-agent");
  await guestPage.waitForURL(/\/login$/);
  await guest.close();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    path.join(out, "results.json"),
    JSON.stringify(
      {
        success: true,
        pagination: true,
        detail_dialog: true,
        live_progress: true,
        grid_and_list: true,
        individual_run_removal: true,
        offline_demo_search: true,
        demo_submission_blocked: true,
        resume_upload: true,
        all_26_sources: true,
        recruiter_owner_server_bound: true,
        unsupported_submission_disabled: true,
        desktop_mobile_dark: true,
        reduced_motion: true,
        notification_mark_all: true,
        root_verified_session_profile: true,
        one_initial_auth_check: true,
        guest_login_required: true,
        runtime_errors: errors,
      },
      null,
      2
    )
  );
  console.log("Job workspace, notifications and session browser checks passed.");
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
