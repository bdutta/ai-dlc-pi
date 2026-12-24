import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(ROOT, "core-compat-manifest.json"), "utf8"));

test("manifest contains every required Bun API symbol and shim mapping", () => {
  const required = [
    "Bun.spawnSync", "Bun.sleepSync", "Bun.markdown", "Bun.stdin", "Bun.JSONC",
    "Bun.TOML", "Bun.spawn", "Bun.semver", "Bun.which", "Bun.YAML",
    "Bun.stringWidth", "Bun.sleep", "Bun.main", "Bun.Glob", "Bun.file",
    "bun:ffi", "bun-shebang", "import.meta.main",
  ];
  const symbols = new Set(manifest.sites.map((s) => s.symbol));
  const transformed = new Set((manifest.transformations ?? []).flatMap((t) => [t.from, t.to]));
  const patchReasons = (manifest.patches ?? []).map((p) => p.reason).join(" ");
  const alias = {
    "bun-shebang": "#!/usr/bin/env bun",
    "import.meta.main": "import.meta.main",
  };
  for (const sym of required) {
    const key = alias[sym] ?? sym;
    const present = symbols.has(sym) || transformed.has(key) || patchReasons.includes(sym) || patchReasons.includes(key);
    assert.ok(present, `missing manifest symbol or transformation for ${sym}`);
  }
  for (const site of manifest.sites) {
    assert.equal(typeof site.file, "string");
    assert.equal(typeof site.line, "number");
    assert.equal(typeof site.kind, "string");
    assert.equal(typeof site.symbol, "string");
    assert.equal(typeof site.shim, "string", `site ${site.file}:${site.line} ${site.symbol} lacks shim mapping`);
    assert.ok(site.shim.length > 0);
  }
  assert.ok(Array.isArray(manifest.patches) && manifest.patches.length > 0, "patch manifest missing");
  assert.ok(manifest.patches.some((p) => p.file === "core/tools/aidlc-locks.ts"), "locks patch not recorded");
  assert.ok(Array.isArray(manifest.transformations) && manifest.transformations.length > 0, "transformation records missing");
});

test("manifest is current with vendored core snapshot", () => {
  const r = spawnSync(process.execPath, ["scripts/catalogue-bun-api.mjs", "--check"], {
    cwd: ROOT, encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test("manifest sites are unique and sorted", () => {
  const keys = manifest.sites.map((s) => `${s.file}:${s.line}:${s.col}:${s.kind}:${s.symbol}`);
  assert.equal(new Set(keys).size, keys.length, "duplicate manifest site keys");
  const sorted = [...manifest.sites].sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1
      : a.line - b.line || (a.col ?? 0) - (b.col ?? 0) || a.kind.localeCompare(b.kind) || a.symbol.localeCompare(b.symbol));
  assert.deepEqual(manifest.sites, sorted);
});
