import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const folder = path.dirname(fileURLToPath(import.meta.url)),
  file = path.join(folder, ".env");
try {
  await fs.access(file);
  console.log("Existing worker .env preserved. No secrets were printed or overwritten.");
  process.exit(0);
} catch {}
const privateData = path
  .join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share"),
    "E2ETracking",
    "job-agent"
  )
  .replaceAll("\\", "/");
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const chromeExists = await fs
  .access(chrome)
  .then(() => true)
  .catch(() => false);
const text = [
  "# PRIVATE server configuration. Paste a newly rotated key locally, never into chat.",
  "JOB_AGENT_PORT=8787",
  "JOB_AGENT_URL=http://127.0.0.1:8787",
  "JOB_AGENT_TOKEN=" + crypto.randomBytes(32).toString("hex"),
  "JOB_AGENT_ENCRYPTION_KEY=" + crypto.randomBytes(32).toString("hex"),
  'JOB_AGENT_DATA_DIR="' + privateData + '"',
  "OPENAI_API_KEY=",
  "OPENAI_MODEL=gpt-4.1-mini",
  'JOB_AGENT_CHROME_PATH="' + (chromeExists ? chrome : "") + '"',
  "JOB_AGENT_ADAPTERS_FILE=",
  "",
].join("\n");
await fs.writeFile(file, text, { flag: "wx", mode: 0o600 });
console.log("Created private automation/job-agent/.env with generated worker secrets.");
console.log("OPENAI_API_KEY is blank: enter your replacement key in the file.");
