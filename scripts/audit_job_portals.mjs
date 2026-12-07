// Read-only diagnostics of the configured public portals. Never logs cookies or credentials.
import fs from "node:fs/promises";
import { launchBrowser, guardedContext } from "../automation/job-agent/browser.mjs";
const sources = JSON.parse(
  await fs.readFile(new URL("../src/features/jobAgent/sources.json", import.meta.url), "utf8")
);
const folder = new URL("../.server-audit/portal-audit/", import.meta.url);
await fs.mkdir(folder, { recursive: true });
const selected = process.argv.slice(2);
const queue = sources.filter((s) => !selected.length || selected.includes(s.id));
const browser = await launchBrowser();
let cursor = 0;
async function work() {
  while (cursor < queue.length) {
    const source = queue[cursor++],
      context = await guardedContext(browser, source),
      page = await context.newPage();
    const api = [];
    const started = Date.now();
    const deadline = setTimeout(() => context.close().catch(() => {}), 45000);
    let result;
    try {
      page.on("response", async (response) => {
        try {
          const url = response.url();
          if (
            /json/i.test(response.headers()["content-type"] || "") &&
            !/analytics|telemetry|consent|tracking|google|facebook/i.test(url)
          ) {
            const text = await response.text();
            if (text.length > 50 && text.length < 2000000) {
              let value;
              try {
                value = JSON.parse(text);
              } catch {
                return;
              }
              api.push({
                url,
                status: response.status(),
                keys: Object.keys(value || {}).slice(0, 25),
              });
              await fs.writeFile(
                new URL(source.id + "-api-" + api.length + ".json", folder),
                JSON.stringify({ url, value })
              );
            }
          }
        } catch {}
      });
      const response = await page.goto(source.url, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});
      result = await page.evaluate(() => ({
        url: location.href,
        title: document.title,
        body: document.body?.innerText.slice(0, 16000),
        inputs: [...document.querySelectorAll("input,select")].map((x) => ({
          tag: x.tagName,
          type: x.type,
          name: x.name,
          id: x.id,
          placeholder: x.getAttribute("placeholder"),
          label: x.getAttribute("aria-label"),
        })),
        buttons: [...document.querySelectorAll("button,input[type=submit]")]
          .map((x) => ({ text: x.innerText || x.value, type: x.type, id: x.id }))
          .slice(0, 35),
        links: [...document.querySelectorAll("a[href]")]
          .map((x) => ({ title: x.innerText.trim(), url: x.href }))
          .filter((x) =>
            /job|career|position|opportunit|opening|search|next|more/i.test(x.title + " " + x.url)
          )
          .slice(0, 100),
        structured: [...document.querySelectorAll('script[type="application/ld+json"]')].map((x) =>
          x.textContent.slice(0, 1000)
        ),
      }));
      result.status = response?.status();
      await fs.writeFile(new URL(source.id + ".html", folder), await page.content());
    } catch (e) {
      result = { error: e.message.split("\n")[0], url: page.url() };
    } finally {
      clearTimeout(deadline);
      result = { sourceId: source.id, ...result, api, elapsedMs: Date.now() - started };
      await fs.writeFile(new URL(source.id + ".json", folder), JSON.stringify(result, null, 2));
      console.log(
        JSON.stringify({
          sourceId: source.id,
          status: result.status,
          error: result.error,
          title: result.title,
          links: result.links?.length,
          apis: api.length,
        })
      );
      await context.close();
    }
  }
}
try {
  await Promise.all([work(), work()]);
} finally {
  await browser.close();
}
