import { searchConfig, relevantTitle, detailUrl } from "./search-config.mjs";
import { allowedUrl, canonicalJob, digest, publicHttps, UserError } from "./policy.mjs";
export async function launchBrowser() {
  const { chromium } = await import("playwright");
  return chromium.launch({
    headless: true,
    ...(process.env.JOB_AGENT_CHROME_PATH
      ? { executablePath: process.env.JOB_AGENT_CHROME_PATH }
      : {}),
  });
}
export async function guardedContext(browser, source, { readOnly = false } = {}) {
  const context = await browser.newContext({
    serviceWorkers: "block",
    acceptDownloads: false,
    javaScriptEnabled: !readOnly || source.id !== "intraedge",
  });
  const cache = new Map();
  await context.route("**/*", async (route) => {
    try {
      const req = route.request(),
        url = req.url(),
        u = new URL(url);
      if (["image", "media", "font"].includes(req.resourceType())) return route.abort();
      if (!cache.has(u.origin))
        cache.set(
          u.origin,
          Promise.race([
            publicHttps(url),
            new Promise((resolve) => {
              const timer = setTimeout(() => resolve(false), 5000);
              timer.unref?.();
            }),
          ])
        );
      if (!(await cache.get(u.origin))) return route.abort();
      if (
        req.isNavigationRequest() &&
        req.frame() === req.frame().page().mainFrame() &&
        !allowedUrl(url, source)
      )
        return route.abort();
      if (req.method() !== "GET" && req.method() !== "HEAD" && !allowedUrl(url, source))
        return route.abort();
      if (/google-analytics|doubleclick|facebook\.com\/tr|hotjar|clarity\.ms/.test(url))
        return route.abort();
      return route.continue();
    } catch {
      return route.abort();
    }
  });
  context.setDefaultTimeout(7000);
  context.setDefaultNavigationTimeout(30000);
  return context;
}
async function blocked(page) {
  const text = (await page.locator("body").innerText()).slice(0, 5000);
  if (
    /verify (?:you are|you're) human|access denied|unusual traffic|checking your browser|complete the captcha|access not allowed|just a moment|not available in your (?:country|region)/i.test(
      text
    )
  )
    throw new UserError("This website requires human verification or blocked the request.");
}
async function visit(page, url, source) {
  if (!allowedUrl(url, source))
    throw new UserError("The website redirected outside this source’s approved hosts.");
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  if (response && response.status() >= 400)
    throw new UserError("Website returned HTTP " + response.status() + ".");
  await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});
  await blocked(page);
  if (!allowedUrl(page.url(), source))
    throw new UserError("The website moved to an unapproved host.");
}
export async function readJobPostings(page, source) {
  const values = await page.locator('script[type="application/ld+json"]').allTextContents();
  const records = [];
  const walk = (value) => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (!value || typeof value !== "object") return;
    const types = [value["@type"]].flat();
    if (types.includes("JobPosting")) records.push(value);
    for (const key of ["@graph", "itemListElement", "item"]) if (value[key]) walk(value[key]);
  };
  for (const value of values)
    try {
      walk(JSON.parse(value));
    } catch {}
  const jobs = [];
  for (const record of records) {
    const url = allowedUrl(record.url || page.url(), source);
    if (!url || !detailUrl(url) || !record.title || !record.description) continue;
    const validThrough = record.validThrough ? Date.parse(record.validThrough) : NaN;
    if (Number.isFinite(validThrough) && validThrough < Date.now()) continue;
    const description = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(String(html), "text/html");
      doc.querySelectorAll("script,style").forEach((x) => x.remove());
      doc.querySelectorAll("p,li,br,h1,h2,h3,h4").forEach((x) => x.prepend("\n"));
      return doc.body.textContent;
    }, String(record.description));
    const locations = [record.jobLocation]
      .flat()
      .filter(Boolean)
      .map((x) =>
        [
          x.address?.addressLocality,
          x.address?.addressRegion,
          x.address?.addressCountry?.name || x.address?.addressCountry,
        ]
          .filter((x) => typeof x === "string")
          .join(", ")
      );
    const canonical = canonicalJob(url);
    jobs.push({
      id: digest(canonical).slice(0, 24),
      url: canonical,
      title: String(record.title).slice(0, 300),
      description: String(description).trim().slice(0, 50000),
      company: String(record.hiringOrganization?.name || source.name).slice(0, 200),
      location: locations.join(" / ") || (record.jobLocationType === "TELECOMMUTE" ? "Remote" : ""),
      employmentType: record.employmentType || "",
      sourceId: source.id,
      sourceName: source.name,
      fetchedAt: new Date().toISOString(),
      score: null,
    });
  }
  return jobs;
}
// Robert Half publishes complete vacancy records in its public search page state.
export async function readPublicStateJobs(page, source) {
  if (source.id !== "robert-half") return [];
  const records = await page.evaluate(() => {
      const raw = window.aemSettings?.rh_job_search?.initialResults?.data?.jobs || [];
      return raw
        .slice(0, 100)
        .filter((record) => typeof record.description === "string")
        .map((record) => {
          const doc = new DOMParser().parseFromString(
            record.description + (record.skills ? "<h2>Requirements</h2>" + record.skills : ""),
            "text/html"
          );
          doc.querySelectorAll("script,style").forEach((x) => x.remove());
          doc.querySelectorAll("p,li,br,h1,h2,h3").forEach((x) => x.prepend("\n"));
          return {
            url: record.job_detail_url,
            title: record.jobtitle,
            description: doc.body.textContent.trim(),
            validThrough: record.date_end,
            location: [record.city, record.stateprovince, record.country]
              .filter(Boolean)
              .join(", "),
            employmentType: record.emptype || "",
          };
        });
    }),
    jobs = [];
  for (const record of records) {
    const url = allowedUrl(record.url, source),
      end = record.validThrough ? Date.parse(record.validThrough) : NaN;
    if (
      !url ||
      !detailUrl(url) ||
      typeof record.title !== "string" ||
      record.description.length < 200 ||
      (Number.isFinite(end) && end < Date.now())
    )
      continue;
    jobs.push({
      ...record,
      id: digest(canonicalJob(url)).slice(0, 24),
      url: canonicalJob(url),
      title: record.title.slice(0, 300),
      description: record.description.slice(0, 50000),
      company: source.name,
      sourceId: source.id,
      sourceName: source.name,
      fetchedAt: new Date().toISOString(),
      score: null,
    });
  }
  return jobs;
}
async function readDetail(page, source, adapter) {
  const structured = await readJobPostings(page, source);
  if (structured.length) return structured;
  // Do not revive expired or invalid structured listings through the DOM fallback.
  if (
    (await page.locator('script[type="application/ld+json"]').allTextContents()).some((text) =>
      /"JobPosting"/.test(text)
    )
  )
    return [];
  if (!detailUrl(page.url())) return [];
  const title = await page
    .locator(adapter.titleSelector || 'h1,[itemprop="title"],h2.job-title,.job-title')
    .filter({ visible: true })
    .first()
    .innerText()
    .catch(() => "");
  if (!title || /^(search|current|available|all|open|find|browse|job listings)/i.test(title))
    return [];
  const description = await page
    .locator(
      adapter.descriptionSelector ||
        '[itemprop="description"],.job-description,#job-description,[data-automation-id="jobPostingDescription"],.job-details,main,article'
    )
    .filter({ visible: true })
    .first()
    .innerText()
    .catch(() => "");
  if (
    description.length < 200 ||
    /no longer available|job (?:has been|is) (?:closed|filled|removed)|position (?:has been|is) filled|job you are (?:looking|searching) for.*(?:filled|closed)/i.test(
      description
    )
  )
    return [];
  const url = allowedUrl(page.url(), source);
  if (!url) return [];
  return [
    {
      id: digest(canonicalJob(url)).slice(0, 24),
      url: canonicalJob(url),
      title: title.trim().slice(0, 300),
      description: description.trim().slice(0, 50000),
      company: source.name,
      location: "",
      sourceId: source.id,
      sourceName: source.name,
      fetchedAt: new Date().toISOString(),
      score: null,
    },
  ];
}
// Inspect public JSON responses generated by the site's own UI; never call private candidate APIs.
export function feedLinks(value, source) {
  const links = [],
    stack = [value];
  let count = 0;
  while (stack.length && count++ < 20000) {
    const x = stack.pop();
    if (!x || typeof x !== "object") continue;
    if (Array.isArray(x)) {
      stack.push(...x.slice(0, 1000));
      continue;
    }
    const title = x.title || x.Title || x.jobTitle || x.JobTitle || x.postingTitle;
    let url =
      x.jobUrl ||
      x.jobURL ||
      x.url ||
      x.URL ||
      x.detailUrl ||
      x.jobDetailUrl ||
      x.externalPath ||
      x.applyUrl;
    // Oracle's public requisition feed and detail anchors use the same requisition ID.
    if (source.id === "hexaware" && x.Id && x.Title && x.PrimaryLocation !== undefined)
      url = source.url.replace(/\/jobs.*$/, "/job/") + encodeURIComponent(x.Id);
    // Phenom publishes this route template in phApp.baseUrlMap on the public search page.
    if (
      ["cai", "teksystems"].includes(source.id) &&
      typeof x.jobSeqNo === "string" &&
      typeof title === "string"
    )
      url =
        source.url.replace(/\/search-results.*$/, "/job/") +
        encodeURIComponent(x.jobSeqNo) +
        "/" +
        encodeURIComponent(title.replace(/[^a-zA-Z0-9]+/g, "-"));
    if (typeof title === "string" && typeof url === "string") {
      try {
        url = new URL(url, source.url).href;
        if (allowedUrl(url, source) && detailUrl(url)) links.push({ title, url });
      } catch {}
    }
    for (const child of Object.values(x)) if (child && typeof child === "object") stack.push(child);
  }
  return links;
}
// Read-only pagination: follow explicit next-page links or listing load-more controls.
// Never click application actions, submit controls, or forms while discovering jobs.
async function advanceListing(page, source, seen) {
  const next = await page
    .locator('a[rel="next"],nav a,[class*="pagination" i] a,a[aria-label*="next" i]')
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (a) =>
            a.getClientRects().length &&
            !a.closest("form") &&
            a.getAttribute("aria-disabled") !== "true"
        )
        .map((a) => ({
          url: a.href,
          label: (a.getAttribute("aria-label") || a.textContent || "").trim(),
          rel: a.getAttribute("rel"),
        }))
    )
    .catch(() => []);
  for (const link of next) {
    if (
      !(link.rel === "next" || /^next(?:\s+page)?(?:\s*[???])?$/i.test(link.label)) ||
      !allowedUrl(link.url, source) ||
      detailUrl(link.url.split("?")[0]) ||
      seen.has(link.url)
    )
      continue;
    seen.add(link.url);
    await visit(page, link.url, source);
    return true;
  }
  const buttons = page
    .getByRole("button", { name: /^(?:load|show) more(?: jobs| results)?$|^next(?: page)?$/i })
    .filter({ visible: true });
  for (const button of await buttons.all()) {
    if (
      !(await button.isEnabled()) ||
      (await button.evaluate(
        (b) => Boolean(b.closest("form")) || b.getAttribute("aria-disabled") === "true"
      ))
    )
      continue;
    const before = await page.locator("body").innerText();
    await button.click({ timeout: 4000 });
    await page.waitForTimeout(800);
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    await blocked(page);
    if (!allowedUrl(page.url(), source))
      throw new UserError("Pagination moved to an unapproved host.");
    return before !== (await page.locator("body").innerText());
  }
  return false;
}
export async function searchSource(browser, source, role, adapter = {}, cancelled = () => false) {
  let timer;
  try {
    return await Promise.race([
      searchPortal(browser, source, role, adapter, cancelled),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new UserError(
                "This portal did not finish within its discovery deadline. Other selected portals will still be checked."
              )
            ),
          130000
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function searchPortal(browser, source, role, adapter = {}, cancelled = () => false) {
  adapter = { ...searchConfig[source.id], ...adapter };
  const context = await guardedContext(browser, source, { readOnly: true }),
    pending = new Set(),
    feed = [];
  let timedOut = false,
    detailFailures = 0,
    checkedDetails = 0,
    queryApplied = false,
    pagesChecked = 0,
    pageLimitReached = false;
  const deadline = setTimeout(() => {
    timedOut = true;
    context.close().catch(() => {});
  }, 120000);
  try {
    const page = await context.newPage();
    page.on("response", (response) => {
      if (
        !allowedUrl(response.url(), source) ||
        !/json/i.test(response.headers()["content-type"] || "") ||
        !/job|requisition|search|widgets/i.test(response.url())
      )
        return;
      const task = (async () => {
        try {
          const text = await response.text();
          if (text.length > 3000000) return;
          feed.push(...feedLinks(JSON.parse(text), source));
        } catch {}
      })();
      pending.add(task);
      task.finally(() => pending.delete(task));
    });
    const jobs = [],
      links = [];
    if (adapter.discoveryUrls) {
      links.push(
        ...adapter.discoveryUrls.filter((x) => allowedUrl(x.url, source) && detailUrl(x.url))
      );
    } else {
      await visit(
        page,
        adapter.searchUrl || (adapter.queryUrl ? adapter.queryUrl(role) : source.url),
        source
      );
      const search = adapter.searchSelector
        ? page.locator(adapter.searchSelector)
        : page.locator("input").filter({ visible: true });
      await search
        .filter({ visible: true })
        .first()
        .waitFor({ state: "visible", timeout: 10000 })
        .catch(() => {});
      for (const field of await search.all()) {
        if (!(await field.isVisible())) continue;
        if (!adapter.searchSelector) {
          const hint = [
            await field.getAttribute("placeholder"),
            await field.getAttribute("aria-label"),
            await field.getAttribute("name"),
          ].join(" ");
          if (!/job title|keywords?|search by.*title|search.*jobs|title.*skill/i.test(hint))
            continue;
        }
        try {
          await field.fill(role);
          if (adapter.searchButtonSelector)
            await page.locator(adapter.searchButtonSelector).click();
          else if (adapter.searchButtonText)
            await page
              .getByRole("button", { name: adapter.searchButtonText, exact: true })
              .filter({ visible: true })
              .first()
              .click();
          else await field.press("Enter");
          await page.waitForTimeout(1800);
          await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});
          queryApplied = true;
        } catch {
          /* Retain the listing page when a native search is unavailable. */
        }
        break;
      }
      const seenPages = new Set([page.url()]);
      for (let listingPage = 0; listingPage < 3 && !timedOut && !cancelled(); listingPage++) {
        pagesChecked++;
        await blocked(page);
        await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll("a[href]")].some((a) =>
                /\/jobs?\/.+|jobdetails|job-details/i.test(a.href)
              ),
            {},
            { timeout: 5000 }
          )
          .catch(() => {});
        await Promise.allSettled([...pending]);
        jobs.push(
          ...(await readJobPostings(page, source)),
          ...(await readPublicStateJobs(page, source))
        );
        if (["cai", "teksystems"].includes(source.id))
          feed.push(
            ...feedLinks(
              await page.evaluate(() => window.phApp?.ddo?.eagerLoadRefineSearch?.data?.jobs || []),
              source
            )
          );
        if (adapter.listingCardSelector && adapter.listingDetailLink) {
          const cards = page.locator(adapter.listingCardSelector),
            count = Math.min(await cards.count(), 10);
          for (let i = 0; i < count && !timedOut && !cancelled(); i++) {
            const card = cards.nth(i),
              title = (await card.innerText()).split("\n")[0];
            if (!relevantTitle(title, role)) continue;
            try {
              const before = await page
                .locator(adapter.listingDetailLink)
                .first()
                .getAttribute("href")
                .catch(() => null);
              await card.click();
              if (i > 0)
                await page
                  .waitForFunction(
                    ({ selector, before }) =>
                      document.querySelector(selector)?.getAttribute("href") !== before,
                    { selector: 'a[href*="/careers/jobs/"]', before },
                    { timeout: 5000 }
                  )
                  .catch(() => {});
              await page.waitForTimeout(250);
              const href = await page
                .locator(adapter.listingDetailLink)
                .first()
                .getAttribute("href");
              if (href) links.push({ title, url: new URL(href, page.url()).href });
            } catch {
              detailFailures++;
            }
          }
        }

        links.push(
          ...(await page.locator("a[href]").evaluateAll((anchors) =>
            anchors.map((a) => ({
              url: a.href,
              title: (
                a.innerText ||
                a.textContent ||
                a.getAttribute("aria-label") ||
                a.getAttribute("title") ||
                ""
              ).trim(),
              context: (
                a.closest('tr,article,li,[class*="job-card"],[class*="job-result"]')?.textContent ||
                ""
              )
                .trim()
                .slice(0, 1500),
            }))
          ))
        );
        // Some boards show only a position number in the link; the row contains its role.
        for (const link of links)
          if (/^\d+$/.test(link.title) || !link.title)
            link.title =
              link.context || decodeURIComponent(new URL(link.url).pathname).replace(/[-_/]/g, " ");
        if (listingPage === 2) {
          pageLimitReached = true;
          break;
        }
        try {
          if (!(await advanceListing(page, source, seenPages))) break;
        } catch {
          detailFailures++;
          break;
        }
      }
    }
    const candidates = [
      ...new Map(
        [...links, ...feed]
          .filter(
            (x) =>
              allowedUrl(x.url, source) &&
              detailUrl(x.url) &&
              (relevantTitle(x.title, role) ||
                adapter.discoveryUrls ||
                /^(view job details|view details|details|apply now)$/i.test(x.title))
          )
          .map((x) => [canonicalJob(x.url), x])
      ).values(),
    ]
      .filter((link) => !jobs.some((job) => canonicalJob(job.url) === canonicalJob(link.url)))
      .slice(0, 32);
    for (const link of candidates) {
      if (cancelled() || timedOut) break;
      checkedDetails++;
      try {
        await visit(page, link.url, source);
        const records = await readDetail(page, source, adapter);
        if (!records.length) detailFailures++;
        jobs.push(...records);
      } catch {
        detailFailures++;
      }
    }
    const unique = [
      ...new Map(
        jobs
          .filter((x) => relevantTitle(x.title, role))
          .map((x) => [x.id, { ...x, verification: "description_retrieved" }])
      ).values(),
    ].slice(0, 60);
    return {
      jobs: unique,
      checkedDetails,
      detailFailures,
      pagesChecked,
      pageLimitReached,
      postingDateFilter: "any",
      method: adapter.discoveryUrls ? "indexed_links" : "portal",
      message: unique.length
        ? `Retrieved ${unique.length} matching job descriptions across ${pagesChecked || 1} listing page(s), with no posting-date restriction. Checked ${checkedDetails} detail links${detailFailures ? `; ${detailFailures} could not be read` : ""}. This is a bounded search, not every vacancy on the site.`
        : queryApplied
          ? "Keyword search was attempted, but no matching full descriptions were readable."
          : "No matching full descriptions were readable on the public job board.",
      state:
        unique.length && !timedOut && !detailFailures && !pageLimitReached
          ? "complete"
          : "needs_attention",
    };
  } catch (error) {
    if (timedOut) throw new UserError("This source exceeded the two-minute discovery limit.");
    throw error;
  } finally {
    clearTimeout(deadline);
    await Promise.race([
      context.close().catch(() => {}),
      new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000);
        timer.unref?.();
      }),
    ]);
  }
}
const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );
export async function submitApplication(
  browser,
  source,
  job,
  run,
  application,
  adapter,
  { beforeSubmit = async () => {} } = {}
) {
  const context = await guardedContext(browser, source);
  let attempted = false;
  try {
    const page = await context.newPage();
    await visit(page, job.url, source);
    if (adapter.applySelector) {
      await page.locator(adapter.applySelector).click();
      await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});
    }
    await blocked(page);
    if (await page.locator("input[type=password]").count())
      throw new UserError("This application requires a candidate account login.");
    if (
      await page
        .locator(adapter.confirmationSelector)
        .filter({ hasText: adapter.confirmationText })
        .isVisible()
        .catch(() => false)
    )
      throw new UserError(
        "Confirmation already appears before submission. Verify the existing application."
      );
    const values = {
      name: run.candidate.name,
      firstName: run.candidate.name.split(" ")[0],
      lastName: run.candidate.name.split(" ").slice(1).join(" "),
      email: run.candidate.email,
      phone: run.candidate.phone,
      authorization: run.preferences.authorization,
      sponsorship: run.preferences.sponsorship === "required" ? "Yes" : "No",
    };
    for (const field of adapter.fields) {
      const value = values[field.answer];
      if (!value) throw new UserError("Candidate answer is missing: " + field.answer + ".");
      const locator = page.locator(field.selector);
      if (field.kind === "select") await locator.selectOption({ label: value });
      else await locator.fill(value);
    }
    if (!adapter.resumeSelector)
      throw new UserError("Resume upload is not configured for this site.");
    const pdfPage = await context.newPage();
    await pdfPage.setContent(
      '<html><head><meta charset="utf-8"><style>body{font:11pt Arial;line-height:1.5;color:#182438;padding:25px}h1{font-size:19pt}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>' +
        escapeHtml(run.candidate.name) +
        "</h1><pre>" +
        escapeHtml(application.resumeText) +
        "</pre></body></html>"
    );
    const pdf = await pdfPage.pdf({ format: "A4", printBackground: true });
    await pdfPage.close();
    await page
      .locator(adapter.resumeSelector)
      .setInputFiles({ name: "Resume.pdf", mimeType: "application/pdf", buffer: pdf });
    // No consent, EEO, eligibility or legal declarations are guessed. Required unmapped controls stop the worker.
    const invalid = await page
      .locator("input:visible,select:visible,textarea:visible")
      .evaluateAll((fields) =>
        fields
          .filter((f) => f.required && !f.checkValidity())
          .map((f) => f.labels?.[0]?.innerText || f.name || f.type)
      );
    if (invalid.length)
      throw new UserError(
        "Required application answers need attention: " + invalid.join(", ").slice(0, 500)
      );
    await blocked(page);
    await beforeSubmit();
    attempted = true;
    await page.locator(adapter.submitSelector).click();
    await page
      .locator(adapter.confirmationSelector)
      .filter({ hasText: adapter.confirmationText })
      .waitFor({ state: "visible", timeout: 20000 });
    return {
      text: (await page.locator(adapter.confirmationSelector).innerText()).slice(0, 2000),
      url: page.url(),
      confirmedAt: new Date().toISOString(),
    };
  } catch (e) {
    e.submissionAttempted = attempted;
    throw e;
  } finally {
    await context.close();
  }
}
