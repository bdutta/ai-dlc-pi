import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = join(ROOT, "core");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else if (name.endsWith(".ts")) out.push(abs);
  }
  return out;
}

test("shipped core runtime has no bun: imports or bun shebangs", () => {
  for (const file of walk(CORE)) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /from\s+["']bun:/, `${file} still imports bun:`);
    assert.ok(!text.startsWith("#!/usr/bin/env bun"), `${file} still has bun shebang`);
  }
});

test("engine imports without executing entry guard and runs when invoked", () => {
  const imported = spawnSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(join(CORE, "tools/aidlc-orchestrate.ts"))})`], {
    cwd: ROOT, encoding: "utf8",
  });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, "");
  const fixture = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/golden/directives.json"), "utf8"));
  const dir = mkdtempSync(join(tmpdir(), "aidlc-node-runtime-"));
  try {
    const env = { ...process.env, PATH: "/usr/bin:/bin", AIDLC_USAGE_TRACKING: "off" };
    delete env.BUN_INSTALL;
    const direct = spawnSync(process.execPath, [join(CORE, "tools/aidlc-orchestrate.ts"), "next", "--project-dir", dir], {
      cwd: ROOT, encoding: "utf8", env,
    });
    assert.equal(direct.status, fixture.exitCode, direct.stderr);
    assert.equal(direct.stdout, fixture.stdout);
    assert.equal(direct.stderr, fixture.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Node process reports no Bun runtime and globalThis.Bun stays undefined", () => {
  const script = `import { Bun } from ${JSON.stringify(join(ROOT, "compat/bun-shim.ts"))}; process.stdout.write(JSON.stringify({bunVersion: process.versions.bun ?? null, globalBun: typeof globalThis.Bun, shimVersion: Bun.version}));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.bunVersion, null);
  assert.equal(parsed.globalBun, "undefined");
  assert.match(parsed.shimVersion, /^\d+\.\d+\.\d+/);
});
