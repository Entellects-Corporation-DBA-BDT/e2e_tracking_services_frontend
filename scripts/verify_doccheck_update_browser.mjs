import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "../automation/job-agent/node_modules/playwright/index.mjs";
const require = createRequire(import.meta.url),
  { jsPDF } = require("jspdf");
const root = process.cwd(),
  out = path.join(root, ".server-audit/doccheck-update-browser");
fs.mkdirSync(out, { recursive: true });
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
    file.endsWith(".wasm")
      ? "application/wasm"
      : file.endsWith(".gz")
        ? "application/gzip"
        : file.endsWith(".js") || file.endsWith(".mjs")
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
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  }),
  context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  }),
  page = await context.newPage(),
  errors = [],
  assets = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (req) => {
  if (req.url().includes("/document-check/ocr/")) assets.push(req.url());
  if (req.method() === "POST") errors.push("Unexpected document POST: " + req.url());
});
await context.route("**/*", (route) => {
  const req = route.request();
  if (req.url().includes("/api/") || req.url().includes("/auth/me"))
    return route.fulfill({
      status: 401,
      contentType: "application/json",
      body: '{"message":"Synthetic guest"}',
    });
  return route.continue();
});
const screenshot = (name) =>
  page.screenshot({ path: path.join(out, name + ".png"), fullPage: true });
const backPdf = new jsPDF();
backPdf.setFontSize(14);
[
  "SYNTHETIC TEST - NOT AN ID",
  "License number: 12345678",
  "DOB: 01/14/1990",
  "Form code: TEST01",
  "REV: 01/01/2020",
  "Class description: Synthetic class",
  "Endorsements: NONE",
  "Restrictions: NONE",
].forEach((line, i) => backPdf.text(line, 20, 25 + i * 12));
try {
  await page.goto(base + "/ai-tools/document-check");
  await page.getByRole("region", { name: "Document Check workspace", exact: true }).waitFor();
  assert.equal(
    await page
      .locator(".ai-tools-content")
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
    true
  );
  assert.equal(
    await page.locator(".lc-fields-scroll").evaluate((el) => el.scrollHeight > el.clientHeight),
    true
  );
  assert.equal(
    await page.locator(".lc-form-footer").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom <= innerHeight && r.top >= 0;
    }),
    true,
    "Actions must remain in the viewport"
  );
  await page.waitForTimeout(400);
  const headerTop = await page
    .locator(".lc-controls")
    .evaluate((el) => el.getBoundingClientRect().top);
  await page.locator(".lc-fields-scroll").evaluate((el) => (el.scrollTop = 250));
  assert.equal(
    await page.locator(".lc-controls").evaluate((el) => el.getBoundingClientRect().top),
    headerTop
  );
  await page.locator(".lc-fields-scroll").evaluate((el) => (el.scrollTop = 0));
  assert.equal(await page.locator(".lc-results>.lc-form-footer").count(), 1);
  assert.equal(await page.locator(".lc-layout>form .lc-form-footer").count(), 0);
  await screenshot("desktop-initial");
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1500;
    canvas.height = 1100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1500, 1100);
    ctx.fillStyle = "black";
    ctx.font = "34px Arial";
    [
      "TEXAS DRIVER LICENSE",
      "SYNTHETIC TEST - NOT AN ID",
      "Last name: EXAMPLE",
      "First name: ALEX",
      "License number: 12345678",
      "DOB: 01/14/1990",
      "ISS: 01/14/2024",
      "EXP: 01/14/2032",
      "Class: C",
      "Sex: F",
      "Endorsements: NONE",
      "Restrictions: NONE",
    ].forEach((line, i) => ctx.fillText(line, 70, 75 + i * 75));
    return canvas.toDataURL("image/png");
  });
  await page.getByLabel("Upload license front").setInputFiles({
    name: "synthetic-front.png",
    mimeType: "image/png",
    buffer: Buffer.from(image.split(",")[1], "base64"),
  });
  await page.waitForFunction(
    () => document.querySelector("#lc-firstName")?.value === "ALEX",
    {},
    { timeout: 180000 }
  );
  await page.getByRole("region", { name: "Pinned uploaded document" }).waitFor();
  assert.equal(await page.locator(".lc-layout>form input[type=file]").count(), 0);
  assert.equal(await page.locator(".lc-document-uploads input[type=file]").count(), 2);
  const previewBounds = await page.locator(".lc-pinned-preview").boundingBox();
  const formBounds = await page.locator(".lc-layout>form").boundingBox();
  assert.ok(previewBounds.x >= formBounds.x + formBounds.width);
  assert.ok((await page.locator(".lc-pinned-preview img").boundingBox()).height > 250);
  await screenshot("desktop-document-right");
  await page.getByRole("button", { name: "Text", exact: true }).click();
  assert.ok((await page.getByLabel("Text read from document").inputValue()).includes("ALEX"));
  await screenshot("desktop-extracted-text");
  await page.getByRole("button", { name: "Document", exact: true }).click();
  const previewTop = await page
    .locator(".lc-pinned-preview")
    .evaluate((el) => el.getBoundingClientRect().top);
  await page.locator(".lc-fields-scroll").evaluate((el) => (el.scrollTop = 300));
  assert.equal(
    await page.locator(".lc-pinned-preview").evaluate((el) => el.getBoundingClientRect().top),
    previewTop
  );
  assert.equal(await page.locator(".lc-hero").count(), 0);
  assert.equal(await page.getByLabel("Issuing state").inputValue(), "TX");
  assert.equal(await page.locator("#lc-dateOfBirth").inputValue(), "1990-01-14");
  assert.equal(await page.locator("#lc-licenseNumber").inputValue(), "12345678");
  await page.getByLabel("Upload license back").setInputFiles({
    name: "synthetic-back.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(backPdf.output("arraybuffer")),
  });
  await page.waitForFunction(
    () => document.querySelector("#lc-backLicenseNumber")?.value === "12345678",
    {},
    { timeout: 120000 }
  );
  assert.equal(await page.locator("#lc-backDateOfBirth").inputValue(), "01/14/1990");
  const scannedPdf = new jsPDF({ format: "a4" });
  scannedPdf.addImage(image, "PNG", 10, 10, 190, 140);
  await page.getByLabel("Upload license front").setInputFiles({
    name: "synthetic-scanned-front.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(scannedPdf.output("arraybuffer")),
  });
  await page.waitForFunction(
    () =>
      document
        .querySelector(".lc-pinned-preview small")
        ?.textContent.includes("synthetic-scanned-front.pdf"),
    {},
    { timeout: 180000 }
  );
  assert.equal(await page.locator("#lc-firstName").inputValue(), "ALEX");
  assert.equal(await page.locator(".lc-upload").count(), 0);
  assert.equal(await page.locator(".lc-reupload").count(), 2);
  await page.locator("#lc-firstName").fill("ALEX CORRECTED");
  await page.getByLabel(/I checked these values/).check();
  await page.getByRole("button", { name: "Check consistency", exact: true }).click();
  await page
    .getByRole("heading", {
      name: /Manual review needed|Inconsistencies found|Passed consistency checks/,
    })
    .waitFor();
  await screenshot("desktop-results");
  for (const [mode, title, absent] of [
    ["Front only", "Front checks", "Back checks"],
    ["Back only", "Back checks", "Front checks"],
    ["Front + back", "Front vs. back checks", "Back checks"],
  ]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await page.getByLabel(/I checked these values/).check();
    await page.getByRole("button", { name: "Check consistency", exact: true }).click();
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: absent, exact: true }).count(), 0);
  }
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF summary" }).click();
  const download = await downloadPromise;
  await download.saveAs(path.join(out, "synthetic-summary.pdf"));
  assert.equal(
    fs.readFileSync(path.join(out, "synthetic-summary.pdf")).subarray(0, 5).toString(),
    "%PDF-"
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true
  );
  assert.equal(
    await page
      .locator(".ai-tools-content")
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
    true
  );
  await screenshot("mobile-results");
  await page.getByRole("button", { name: "Document fields", exact: true }).click();
  await screenshot("mobile-fields");
  await page.getByRole("button", { name: "Use dark theme", exact: true }).click();
  await screenshot("mobile-dark");
  await page.getByRole("button", { name: "Document & results", exact: true }).click();
  assert.equal(
    await page
      .locator(".lc-form-footer")
      .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    true
  );
  await page.getByRole("button", { name: "Clear session", exact: true }).click();
  assert.equal(await page.locator("#lc-firstName").inputValue(), "");
  assert.equal(await page.locator("#lc-backLicenseNumber").inputValue(), "");
  await page.reload();
  await page.getByRole("region", { name: "Document Check workspace", exact: true }).waitFor();
  assert.equal(await page.locator("#lc-firstName").inputValue(), "");
  assert.equal(
    await page.getByRole("button", { name: "Document package review", exact: true }).count(),
    0
  );
  assert.equal(
    assets.some((url) => url.includes("eng.traineddata.gz")),
    true
  );
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    path.join(out, "results.json"),
    JSON.stringify(
      {
        imageOCR: true,
        embeddedPdf: true,
        scannedPdf: true,
        editableFields: true,
        pdfReport: true,
        mobile: true,
        darkMode: true,
        clearAndReload: true,
        drivingLicenseOnly: true,
        errors,
      },
      null,
      2
    )
  );
  console.log(
    "DocCheck image OCR, PDF extraction, editable fields, reporting and responsive checks passed."
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
