import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { launchBrowser, searchSource, submitApplication } from "../browser.mjs";
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
if (!process.env.JOB_AGENT_CHROME_PATH && fs.existsSync(chrome))
  process.env.JOB_AGENT_CHROME_PATH = chrome;
const source = {
  id: "fixture",
  name: "Synthetic source",
  url: "https://jobs.example.test/jobs/",
  hosts: ["jobs.example.test"],
};
const posting = {
  "@type": "JobPosting",
  title: "Java Developer",
  description: "<p>Build Java and SQL applications with a collaborative engineering team.</p>",
  hiringOrganization: { name: "Synthetic Company" },
  jobLocation: { address: { addressLocality: "Test City" } },
  url: "https://jobs.example.test/job/1",
};
// Every request is fulfilled from synthetic HTML. Tests never contact a job website.
function fixtureBrowser(browser, html) {
  return {
    newContext: async (options) => {
      const context = await browser.newContext(options);
      context.route = async (pattern) => {
        await Object.getPrototypeOf(context).route.call(context, pattern, async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname !== "jobs.example.test") return route.abort();
          await route.fulfill({ status: 200, contentType: "text/html", body: html(url) });
        });
      };
      return context;
    },
  };
}
const adapter = {
  applySelector: "#apply",
  fields: [
    { selector: "#name", answer: "name" },
    { selector: "#email", answer: "email" },
  ],
  resumeSelector: "#resume",
  submitSelector: "#submit",
  confirmationSelector: "#receipt",
  confirmationText: "Application received",
};
const run = {
  candidate: { name: "Synthetic Candidate", email: "candidate@example.test" },
  preferences: { authorization: "Verified", sponsorship: "not_required" },
};
const form = (extra) =>
  `<main><h1>Java Developer</h1><button id="apply">Apply</button><form onsubmit="event.preventDefault();document.getElementById('receipt').hidden=false"><input id="name" required><input id="email" type="email" required><input id="resume" type="file" required>${extra}<button id="submit" type="submit">Submit application</button></form><div id="receipt" hidden>Application received: SYNTHETIC-123</div></main>`;
test("browser search extracts actual job evidence and excludes expired or foreign-host listings", async () => {
  const browser = await launchBrowser();
  try {
    const wrapped = fixtureBrowser(browser, (url) =>
      url.pathname === "/jobs/"
        ? '<main><a href="/job/1">Java Developer</a></main>'
        : '<script type="application/ld+json">' +
          JSON.stringify([
            posting,
            {
              ...posting,
              title: "Expired Java Developer",
              validThrough: "2020-01-01",
              url: "https://jobs.example.test/job/2",
            },
            { ...posting, url: "https://evil.example.test/job/3" },
          ]) +
          "</script><h1>Java Developer</h1>"
    );
    const result = await searchSource(wrapped, source, "Java Developer");
    assert.equal(result.jobs.length, 1);
    assert.equal(result.jobs[0].company, "Synthetic Company");
    assert.match(result.jobs[0].description, /Build Java/);
  } finally {
    await browser.close();
  }
});
test("submission uploads a generated resume and requires a new visible website receipt", async () => {
  const browser = await launchBrowser();
  let attempts = 0;
  try {
    const wrapped = fixtureBrowser(browser, () => form(""));
    const result = await submitApplication(
      wrapped,
      source,
      { url: "https://jobs.example.test/job/1" },
      run,
      { resumeText: "Original verified experience in Java and SQL." },
      adapter,
      {
        beforeSubmit: async () => {
          attempts++;
        },
      }
    );
    assert.equal(attempts, 1);
    assert.match(result.text, /SYNTHETIC-123/);
    assert.ok(result.confirmedAt);
  } finally {
    await browser.close();
  }
});
test("unanswered required declarations stop the agent before submission", async () => {
  const browser = await launchBrowser();
  let attempts = 0;
  try {
    const wrapped = fixtureBrowser(browser, () =>
      form('<label>Work declaration<input name="declaration" required></label>')
    );
    await assert.rejects(
      () =>
        submitApplication(
          wrapped,
          source,
          { url: "https://jobs.example.test/job/1" },
          run,
          { resumeText: "Verified experience" },
          adapter,
          {
            beforeSubmit: async () => {
              attempts++;
            },
          }
        ),
      (error) => /answers need attention/.test(error.message) && !error.submissionAttempted
    );
    assert.equal(attempts, 0);
  } finally {
    await browser.close();
  }
});

test("split-view job cards expose distinct detail links and descriptions without application clicks", async () => {
  const browser = await launchBrowser();
  try {
    const wrapped = fixtureBrowser(browser, (url) =>
      url.pathname === "/jobs/"
        ? `<main><input id="keyword"><button class="card" onclick="document.querySelector('#detail').href='/careers/jobs/1'">Java Developer One</button><button class="card" onclick="document.querySelector('#detail').href='/careers/jobs/2'">Java Developer Two</button><a id="detail" href="/careers/jobs/1">View Job Details</a></main>`
        : '<script type="application/ld+json">' +
          JSON.stringify({
            ...posting,
            url: url.href,
            title: "Java Developer " + url.pathname.split("/").pop(),
          }) +
          "</script>"
    );
    const result = await searchSource(wrapped, source, "Java Developer", {
      searchSelector: "#keyword",
      listingCardSelector: ".card",
      listingDetailLink: "#detail",
    });
    assert.equal(result.jobs.length, 2);
    assert.equal(new Set(result.jobs.map((x) => x.url)).size, 2);
  } finally {
    await browser.close();
  }
});

test("an expired structured posting cannot be revived by a long visible description", async () => {
  const browser = await launchBrowser();
  try {
    const wrapped = fixtureBrowser(browser, (url) =>
      url.pathname === "/jobs/"
        ? '<a href="/job/expired">Java Developer</a>'
        : '<script type="application/ld+json">' +
          JSON.stringify({ ...posting, url: url.href, validThrough: "2020-01-01" }) +
          "</script><main><h1>Java Developer</h1><p>" +
          "Java software development experience. ".repeat(20) +
          "</p></main>"
    );
    const result = await searchSource(wrapped, source, "Java Developer");
    assert.equal(result.jobs.length, 0);
  } finally {
    await browser.close();
  }
});

test("public embedded descriptions retain valid original URLs and reject expired or foreign records", async () => {
  const browser = await launchBrowser();
  try {
    const record = {
      jobtitle: "Java Developer",
      description: "<p>" + "Build Java and SQL applications. ".repeat(12) + "</p>",
      job_detail_url: "https://jobs.example.test/job/current",
      date_end: "2099-12-31",
      city: "Test City",
      country: "US",
    };
    const wrapped = fixtureBrowser(
      browser,
      () =>
        "<main><h1>Search Jobs</h1></main><script>window.aemSettings=" +
        JSON.stringify({
          rh_job_search: {
            initialResults: {
              data: {
                jobs: [
                  record,
                  {
                    ...record,
                    date_end: "2020-01-01",
                    job_detail_url: "https://jobs.example.test/job/expired",
                  },
                  { ...record, job_detail_url: "https://evil.test/job/foreign" },
                ],
              },
            },
          },
        }) +
        "</script>"
    );
    const result = await searchSource(wrapped, { ...source, id: "robert-half" }, "Java Developer", {
      queryUrl: () => source.url,
    });
    assert.equal(result.jobs.length, 1);
    assert.equal(result.jobs[0].url, record.job_detail_url);
    assert.match(result.jobs[0].description, /Build Java and SQL/);
  } finally {
    await browser.close();
  }
});

test("older postings remain eligible and discovery follows approved next listing pages", async () => {
  const browser = await launchBrowser();
  try {
    const wrapped = fixtureBrowser(browser, (url) =>
      url.pathname === "/jobs/"
        ? `<main><a href="/job/old">Java Developer</a>${url.search ? "" : '<nav><a rel="next" href="/jobs/?page=2">Next page</a></nav>'}${url.search ? '<a href="/job/second">Java Developer</a>' : ""}</main>`
        : '<script type="application/ld+json">' +
          JSON.stringify({
            ...posting,
            url: url.href,
            datePosted: "2018-01-01",
            validThrough: "2099-12-31",
          }) +
          "</script>"
    );
    const result = await searchSource(wrapped, source, "Java Developer");
    assert.equal(result.jobs.length, 2);
    assert.equal(result.pagesChecked, 2);
    assert.equal(result.postingDateFilter, "any");
    assert.equal(result.pageLimitReached, false);
    assert.match(result.message, /no posting-date restriction/);
  } finally {
    await browser.close();
  }
});

test("discovery never treats a next button inside an application form as pagination", async () => {
  const browser = await launchBrowser();
  try {
    const wrapped = fixtureBrowser(browser, (url) =>
      url.pathname === "/jobs/"
        ? '<a href="/job/old">Java Developer</a><form><button>Next</button></form>'
        : '<script type="application/ld+json">' +
          JSON.stringify({ ...posting, url: url.href, datePosted: "2018-01-01" }) +
          "</script>"
    );
    const result = await searchSource(wrapped, source, "Java Developer");
    assert.equal(result.pagesChecked, 1);
    assert.equal(result.jobs.length, 1);
  } finally {
    await browser.close();
  }
});
