import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import net from "node:net";
import { spawn } from "node:child_process";
import { Store } from "../store.mjs";
test("worker HTTP authentication, owner isolation and configuration failures are enforced", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-worker-http-"));
  const token = crypto.randomBytes(32).toString("hex"),
    key = crypto.randomBytes(32).toString("hex");
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const store = new Store(directory, key);
  await store.init();
  const id = crypto.randomUUID();
  await store.save({
    id,
    owner: "7",
    state: "ready",
    candidate: { name: "Synthetic" },
    applications: [],
    jobs: [],
  });
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      OPENAI_API_KEY: "",
      OPENAI_MODEL: "",
      JOB_AGENT_TOKEN: token,
      JOB_AGENT_ENCRYPTION_KEY: key,
      JOB_AGENT_DATA_DIR: directory,
      JOB_AGENT_PORT: String(port),
      JOB_AGENT_ADAPTERS_FILE: "",
    },
    windowsHide: true,
    stdio: "ignore",
  });
  const base = "http://127.0.0.1:" + port,
    headers = {
      Authorization: "Bearer " + token,
      "X-E2E-User": "7",
      "Content-Type": "application/json",
    };
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(base + "/status");
        ready = true;
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(ready, true);
    assert.equal((await fetch(base + "/status")).status, 401);
    const status = await fetch(base + "/status", { headers });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).data.aiReady, false);
    assert.equal((await fetch(base + "/runs/" + id, { headers })).status, 200);
    assert.equal(
      (await fetch(base + "/runs/" + id, { headers: { ...headers, "X-E2E-User": "8" } })).status,
      404
    );
    assert.equal(
      (
        await fetch(base + "/runs/" + id + "/submit", {
          method: "POST",
          headers,
          body: JSON.stringify({ jobId: "invented" }),
        })
      ).status,
      422
    );
    assert.equal(
      (
        await fetch(base + "/runs", {
          method: "POST",
          headers,
          body: JSON.stringify({ authorized: false }),
        })
      ).status,
      422
    );
    assert.equal(
      (
        await fetch(base + "/runs/" + id + "/delete", {
          method: "POST",
          headers: { ...headers, "X-E2E-User": "8" },
          body: "{}",
        })
      ).status,
      404
    );
    assert.equal(
      (await fetch(base + "/runs/" + id + "/delete", { method: "POST", headers, body: "{}" }))
        .status,
      200
    );
    assert.equal((await fetch(base + "/runs/" + id, { headers })).status, 404);
  } finally {
    child.kill();
    await new Promise((r) => child.once("exit", r));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
