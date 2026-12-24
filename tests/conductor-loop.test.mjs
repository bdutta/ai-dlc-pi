import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import aidlcExtension from "../extensions/index.ts";
import { nextDirective, parseDirectiveJson, reportDirective, runConductorStep, runEngine } from "../extensions/adapters/conductor.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const golden = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/golden/directives.json"), "utf8"));

test("engine next emits a valid directive matching golden on empty project", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-conductor-next-"));
  try {
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const out = nextDirective({ projectDir: dir, env });
    assert.equal(out.directive.kind, "print");
    assert.equal(out.result.stdout, golden.stdout);
    assert.equal(out.result.stderr, golden.stderr);
    assert.equal(out.result.exitCode, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("conductor forwards directive verbatim with no field rewriting", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-conductor-fwd-"));
  try {
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const rawFromEngine = runEngine(["next"], { projectDir: dir, env }).stdout.trim();
    let forwardedRaw = "";
    let forwardedObj;
    const result = await runConductorStep({ projectDir: dir, env }, {
      forwardDirective(directive, raw) {
        forwardedRaw = raw;
        forwardedObj = directive;
      },
    });
    assert.equal(forwardedRaw, rawFromEngine);
    assert.deepEqual(forwardedObj, parseDirectiveJson(rawFromEngine).directive);
    assert.deepEqual(result.forwarded, forwardedObj);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reportDirective handles engine error directive without swallowing structured response", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-conductor-report-"));
  try {
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const out = reportDirective({
      projectDir: dir,
      env,
      stage: "requirements-analysis",
      resultValue: "skipped",
      reason: "not-applicable-test",
    });
    assert.equal(out.directive.kind, "error");
    assert.match(out.directive.message, /No active intent workflow state found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runConductorStep reports when outcome is supplied", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-conductor-step-"));
  try {
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const forwarded = [];
    const out = await runConductorStep({
      projectDir: dir,
      env,
      outcome: { stage: "requirements-analysis", resultValue: "skipped", reason: "not-applicable-test" },
    }, { forwardDirective(d) { forwarded.push(d); } });
    assert.equal(forwarded.length, 1);
    assert.equal(out.reported.kind, "error");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("extension factory exposes conductor without import-time engine spawn", () => {
  const pi = { registerCommand() {}, registerTool() {}, on() {} };
  const info = aidlcExtension(pi, { harness: "pi" });
  assert.equal(typeof info.conductor?.nextDirective, "function");
  assert.equal(typeof info.conductor?.runConductorStep, "function");
});
