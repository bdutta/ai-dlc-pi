import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test("UPSTREAM.md records pinned repo/version/commit", () => {
  const up = read("UPSTREAM.md");
  assert.match(up, /awslabs\/aidlc-workflows/);
  assert.match(up, /2\.12\.0/);
  assert.match(up, /3ddf616bceee11076d34d7617dadbbd5a9741282/);
  assert.match(up, /MIT No Attribution/);
});

test("upstream license and attribution preserved", () => {
  assert.match(read("LICENSE.upstream"), /^MIT No Attribution/);
  const notices = read("THIRD_PARTY_NOTICES.md");
  assert.match(notices, /MIT-0/);
  assert.match(notices, /Amazon\.com, Inc\. or its affiliates/);
});

test("vendored core version and counts match upstream 2.12.0", () => {
  assert.match(read("core/tools/aidlc-version.ts"), /export const AIDLC_VERSION = "2\.12\.0";/);
  const count = (dir, ext) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(ext)).length;
  assert.equal(count("core/agents", ".md"), 14);
  assert.equal(count("core/scopes", ".md"), 11);
  assert.equal(count("core/sensors", ".md"), 6);
  assert.ok(existsSync(join(ROOT, "core/tools/aidlc-orchestrate.ts")));
});

test(".gitignore ignores node_modules and package baseline pins node", () => {
  assert.match(read(".gitignore"), /node_modules\//);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.engines.node, ">=22.13");
  assert.match(pkg.scripts.test, /node --test/);
});
