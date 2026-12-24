import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Bun, FFIType, isMainEntry, sleepSync, which, stringWidth, dlopen } from "../../compat/bun-shim.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

test("JSONC.parse handles comments, trailing commas and // inside strings", () => {
  const value = Bun.JSONC.parse(`{
    // line comment
    "url": "https://example.test/a//b",
    /* block */
    "list": [1, 2, 3,],
  }`);
  assert.deepEqual(value, { url: "https://example.test/a//b", list: [1, 2, 3] });
});

test("TOML.parse handles sections, arrays, strings and scalars", () => {
  const value = Bun.TOML.parse(`title = "demo"
count = 3
enabled = true
list = ["a", "b"]
[owner]
name = 'Ada'
`);
  assert.deepEqual(value, { title: "demo", count: 3, enabled: true, list: ["a", "b"], owner: { name: "Ada" } });
});

test("YAML.parse handles simple mappings and lists", () => {
  assert.deepEqual(Bun.YAML.parse("name: demo\nitems:\n  - one\n  - two\n"), { name: "demo", items: ["one", "two"] });
});

test("spawnSync preserves exitCode/stdout/stderr", () => {
  const ok = Bun.spawnSync([process.execPath, "-e", "process.stdout.write('out'); process.stderr.write('err')"], { stdout: "pipe", stderr: "pipe" });
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.stdout.toString(), "out");
  assert.equal(ok.stderr.toString(), "err");
  const bad = Bun.spawnSync([process.execPath, "-e", "process.exit(7)"], { stdout: "pipe", stderr: "pipe" });
  assert.equal(bad.exitCode, 7);
  assert.equal(bad.success, false);
  const opts = Bun.spawnSync({ cmd: [process.execPath, "-e", "process.stdout.write('x')"], stdout: "pipe", stderr: "pipe" });
  assert.equal(opts.exitCode, 0);
  assert.equal(opts.stdout.toString(), "x");
});

test("sleepSync waits at least the requested duration", () => {
  const start = Date.now();
  sleepSync(25);
  assert.ok(Date.now() - start >= 20);
});

test("semver, which, Glob, stringWidth, file and FFI shim behavior", async () => {
  assert.equal(Bun.semver.satisfies("2.12.0", "^2.10.0"), true);
  assert.equal(Bun.semver.satisfies("3.0.0", "^2.10.0"), false);
  assert.equal(Bun.semver.satisfies("2.12.0", ">=2.10.0 <3.0.0"), true);
  assert.equal(which("definitely-not-a-real-binary-aidlc"), null);
  assert.ok(which("node") || which(process.execPath));
  assert.equal(new Bun.Glob("**/*.md").match("docs/readme.md"), true);
  assert.equal(new Bun.Glob("*.ts").match("a/b.ts"), false);
  assert.equal(stringWidth("abc"), 3);
  assert.equal(stringWidth("\u001b[31mab\u001b[0m"), 2);
  assert.equal(stringWidth("中"), 2);
  assert.equal(FFIType.ptr, "ptr");
  assert.throws(() => dlopen(), /bun:ffi is not available/);
  const dir = mkdtempSync(join(tmpdir(), "aidlc-shim-test-"));
  try {
    const p = join(dir, "file.txt");
    writeFileSync(p, "hello");
    assert.equal(await Bun.file(p).text(), "hello");
    assert.equal(Bun.file(p).exists(), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Bun.stdin.text reads piped stdin in a Node process", () => {
  const script = `import { Bun } from "${join(ROOT, "compat/bun-shim.ts").replaceAll("\\", "\\\\")}"; process.stdout.write(await Bun.stdin.text());`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { input: "hello stdin", encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "hello stdin");
});

test("isMainEntry detects direct script invocation", () => {
  const self = new URL(import.meta.url).href;
  assert.equal(isMainEntry(self, fileURLToPath(import.meta.url)), true);
  assert.equal(isMainEntry(self, "/tmp/other-file.mjs"), false);
});
