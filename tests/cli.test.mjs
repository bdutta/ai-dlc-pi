import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import aidlcExtension from "../extensions/index.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("bin/aidlc version and init fallback work", () => {
  const ver = spawnSync(process.execPath, [join(ROOT, "bin/aidlc"), "version"], { encoding: "utf8" });
  assert.equal(ver.status, 0, ver.stderr);
  assert.match(ver.stdout, /2\.12\.0/);
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cli-"));
  try {
    const init = spawnSync(process.execPath, [join(ROOT, "bin/aidlc"), "init", "--project-dir", dir, "--harness", "pig"], { encoding: "utf8" });
    assert.equal(init.status, 0, init.stderr);
    assert.ok(existsSync(join(dir, "aidlc/active-space")));
    assert.ok(existsSync(join(dir, ".pig/aidlc.json")));
    assert.match(init.stdout, /"ok": true/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("in-session /aidlc init uses same bootstrap and help documents fallback", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cli-session-"));
  try {
    const commands = new Map();
    const pi = { registerCommand(n, o) { commands.set(n, o); }, registerTool() {}, on() {} };
    aidlcExtension(pi, { harness: "pi" });
    const out = await commands.get("aidlc").handler("init", { cwd: dir });
    assert.match(out, /AI-DLC init complete/);
    assert.ok(existsSync(join(dir, "aidlc.settings.json")));
    const help = await commands.get("aidlc").handler("--help", { cwd: dir });
    assert.match(help, /bin\/aidlc init/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
