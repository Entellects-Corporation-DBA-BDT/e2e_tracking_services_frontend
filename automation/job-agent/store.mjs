import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { UserError } from "./policy.mjs";
export class Store {
  constructor(directory, key) {
    if (!path.isAbsolute(directory || ""))
      throw Error("JOB_AGENT_DATA_DIR must be an absolute private directory.");
    if (!/^[a-f0-9]{64}$/i.test(key || ""))
      throw Error("Configure a 32-byte JOB_AGENT_ENCRYPTION_KEY.");
    this.directory = directory;
    this.key = Buffer.from(key, "hex");
  }
  async init() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
  }
  location(owner, id) {
    if (!/^\d{1,10}$/.test(String(owner)) || !/^[-a-f0-9]{36}$/.test(id))
      throw new UserError("Run not found.", 404);
    return path.join(this.directory, owner + "_" + id + ".enc");
  }
  encode(value) {
    const iv = crypto.randomBytes(12),
      cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv),
      bytes = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
  }
  decode(bytes) {
    const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")
    );
  }
  async save(run) {
    run.updatedAt = new Date().toISOString();
    const file = this.location(run.owner, run.id),
      temp = file + ".tmp",
      bytes = this.encode(run);
    const pending = (this.writes || Promise.resolve()).then(async () => {
      await fs.writeFile(temp, bytes, { mode: 0o600 });
      await fs.rename(temp, file);
    });
    this.writes = pending.catch(() => {});
    await pending;
  }
  async read(owner, id) {
    try {
      return this.decode(await fs.readFile(this.location(owner, id)));
    } catch (e) {
      if (e.code === "ENOENT") throw new UserError("Run not found.", 404);
      throw e;
    }
  }
  async remove(owner, id) {
    await (this.writes || Promise.resolve());
    await this.read(owner, id);
    await fs.unlink(this.location(owner, id));
  }
  async list(owner) {
    const files = (await fs.readdir(this.directory)).filter(
      (x) => x.startsWith(owner + "_") && x.endsWith(".enc")
    );
    const runs = [];
    for (const file of files) {
      const run = this.decode(await fs.readFile(path.join(this.directory, file)));
      runs.push({
        id: run.id,
        candidateName: run.candidate.name,
        state: run.state,
        updatedAt: run.updatedAt,
      });
    }
    return runs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async recover() {
    for (const file of await fs.readdir(this.directory)) {
      if (!/^\d+_[-a-f0-9]{36}\.enc$/.test(file)) continue;
      const run = this.decode(await fs.readFile(path.join(this.directory, file)));
      let changed = false;
      if (["queued", "analyzing", "searching", "preparing"].includes(run.state)) {
        run.state = "interrupted";
        changed = true;
      }
      for (const application of run.applications) {
        if (["preparing", "submitting"].includes(application.state)) {
          application.state = application.state === "submitting" ? "uncertain" : "needs_attention";
          application.message = "Worker restarted. Check the website before retrying a submission.";
          changed = true;
        }
      }
      if (changed) await this.save(run);
    }
  }
  async claimSubmission(key) {
    const file = path.join(this.directory, "submission_" + key + ".lock");
    try {
      await fs.writeFile(file, JSON.stringify({ state: "started", at: new Date().toISOString() }), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code === "EEXIST")
        throw new UserError(
          "An application for this candidate and job was already attempted. Verify its receipt before retrying.",
          409
        );
      throw e;
    }
  }
}
