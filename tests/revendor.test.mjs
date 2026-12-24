import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRepo, dryRunPlan, applySyntheticPatch } from "../scripts/revendor.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("divergence log documents D-01..D-11 with rationale and verification", () => {
  const log = readFileSync(join(ROOT, "docs/DIVERGENCE-LOG.md"), "utf8");
  for (let i = 1; i <= 11; i++) assert.ok(log.includes(`| D-${String(i).padStart(2, "0")} |`), `missing D-${i}`);
  assert.match(log, /Rationale/);
  assert.match(log, /Verification/);
  for (const id of ["bugs", "Bug"] ) { /* noop */ }
  assert.match(log, /CORE-02/);
  assert.match(log, /QUAL/);
  assert.match(log, /tests\/[a-z0-9-]+\.test\.mjs/);
});

test("REVENDOR.md documents ordered procedure and revendor check passes", () => {
  const doc = readFileSync(join(ROOT, "docs/REVENDOR.md"), "utf8");
  assert.match(doc, /scripts\/revendor\.mjs --check/);
  assert.match(doc, /generate-bun-golden/);
  assert.match(doc, /core-compat-manifest/);
  const r = spawnSync(process.execPath, ["scripts/revendor.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(checkRepo().ok, true);
});

test("revendor dry-run makes no writes and synthetic patch exercise validates commit/version/drift", () => {
  const before = readFileSync(join(ROOT, "UPSTREAM.md"), "utf8");
  const r = spawnSync(process.execPath, ["scripts/revendor.mjs", "--dry-run"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /regenerate Bun golden fixtures/);
  assert.equal(readFileSync(join(ROOT, "UPSTREAM.md"), "utf8"), before);
  const src = mkdtempSync(join(tmpdir(), "aidlc-revendor-src-"));
  try {
    mkdirSync(join(src, "tools"), { recursive: true });
    writeFileSync(join(src, "tools/aidlc-version.ts"), 'export const AIDLC_VERSION = "2.12.0";\n');
    const ok = applySyntheticPatch({ source: src, commit: "3ddf616bceee11076d34d7617dadbbd5a9741282", version: "2.12.0" });
    assert.equal(ok.ok, true);
    assert.ok(ok.plan.length >= 5);
    const badCommit = applySyntheticPatch({ source: src, commit: "deadbeef", version: "2.12.0" });
    assert.equal(badCommit.ok, false);
    assert.match(badCommit.errors.join(" "), /unexpected commit/);
    const badVersion = applySyntheticPatch({ source: src, commit: "3ddf616bceee11076d34d7617dadbbd5a9741282", version: "9.9.9" });
    assert.equal(badVersion.ok, false);
    assert.match(badVersion.errors.join(" "), /unexpected version/);
    const r2 = spawnSync(process.execPath, ["scripts/revendor.mjs", "--dry-run", "--source", src, "--commit", "3ddf616bceee11076d34d7617dadbbd5a9741282"], { cwd: ROOT, encoding: "utf8" });
    assert.equal(r2.status, 0, r2.stderr);
  } finally { rmSync(src, { recursive: true, force: true }); }
});
