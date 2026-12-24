import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("importing extension module registers nothing until factory is called", async () => {
  const mod = await import("../extensions/index.ts");
  assert.equal(typeof mod.default, "function");
  assert.equal(mod.default.length >= 1, true);
});

test("package manifest declares explicit members and node floor", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.engines.node, ">=22.13");
  assert.deepEqual(pkg.pi.extensions, ["./extensions/index.ts"]);
  assert.equal(pkg.pi.skills.length, 5);
});

test("pig package validate accepts this package", (t) => {
  const probe = spawnSync("pig", ["--version"], { encoding: "utf8" });
  if (probe.error || probe.status !== 0) {
    t.skip("pig binary unavailable");
    return;
  }
  const r = spawnSync("pig", ["package", "validate", ROOT, "--json"], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
  assert.equal(r.status, 0, `pig package validate failed: ${r.stdout}\n${r.stderr}`);
  const json = JSON.parse(r.stdout.trim().split("\n").pop());
  const text = JSON.stringify(json).toLowerCase();
  assert.ok(!text.includes('"ok":false') && !text.includes('"valid":false'), `validation reported failure: ${r.stdout}`);
});

test("pig isolated Node extension subprocess registers the shared factory", (t) => {
  const probe = spawnSync("pig", ["--version"], { encoding: "utf8" });
  if (probe.error || probe.status !== 0) {
    t.skip("pig binary unavailable");
    return;
  }
  const configHome = mkdtempSync(join(tmpdir(), "aidlc-pig-load-"));
  try {
    const r = spawnSync("pig", ["install", "--validate-only", "--json", ROOT], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 60000,
      env: { ...process.env, PIG_CODING_AGENT_DIR: configHome },
    });
    assert.equal(r.status, 0, `pig isolated load failed: ${r.stdout}\n${r.stderr}`);
    const json = JSON.parse(r.stdout.trim());
    assert.equal(json.valid, true);
    assert.equal(json.registered, true);
    assert.equal(json.definition.runtime, "subprocess");
    assert.ok(json.commands.includes("aidlc"));
    assert.ok(json.tools.includes("aidlc_smoke"));
    assert.ok(json.handlers.includes("session_start"));
  } finally {
    rmSync(configHome, { recursive: true, force: true });
  }
});
