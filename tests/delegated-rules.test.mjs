import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { createChildSessionDispatcher, assertDelegatedRulesPresent } from "../extensions/adapters/dispatcher.ts";
import { createReviewerDispatcher } from "../extensions/adapters/reviewer-dispatch.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-del-rules-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] requirements-analysis — EXECUTE\n");
  return dir;
}

test("delegated child brief includes full rule layers, knowledge, digest and rules precede brief", async () => {
  const dir = setup();
  try {
    let optsSeen = null;
    const host = { async newSession(opts) { optsSeen = opts; return { ok: true }; } };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 1 });
    const res = await dispatcher.dispatch({ stage: "requirements-analysis", agent: "aidlc-product-agent", mode: "subagent", directive: { mode: "subagent", lead_agent: "aidlc-product-agent" } });
    assert.equal(res.result.status, "completed");
    assert.match(optsSeen.brief, /Rule source: .*org\.md/);
    assert.match(optsSeen.brief, /Rule source: .*team\.md/);
    assert.match(optsSeen.brief, /Rule source: .*project\.md/);
    assert.match(optsSeen.brief, /Rule source: .*phases\/inception\.md/);
    assert.match(optsSeen.brief, /Knowledge layer:/);
    assert.ok(optsSeen.brief.indexOf("# AI-DLC stage rules") < optsSeen.brief.indexOf("# Agent brief"));
    assert.match(optsSeen.metadata.ruleDigest, /^[0-9a-f]{64}$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("missing rule proof or unknown stage blocks child spawn", async () => {
  assert.throws(() => assertDelegatedRulesPresent("no rules here", { delivered: false, digest: "" }), /missing rule delivery proof/);
  assert.throws(() => assertDelegatedRulesPresent("no rules here", { delivered: true, digest: "abc" }), /missing stage rules/);
  const dir = setup();
  try {
    let spawned = 0;
    const host = { async newSession() { spawned++; return { ok: true }; } };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 1 });
    await assert.rejects(() => dispatcher.dispatch({ stage: "unknown-stage-xyz", agent: "aidlc-product-agent", mode: "subagent", directive: {} }), /Unknown stage/);
    assert.equal(spawned, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("reviewer brief includes scope/exempt plus rules", async () => {
  const dir = setup();
  try {
    let optsSeen = null;
    const host = { async newSession(opts) { optsSeen = opts; return { ok: true, observed: true }; } };
    const rd = createReviewerDispatcher({ host, projectDir: dir, sessionId: "s1" });
    await rd.dispatchReviewer({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", exempt: ["shared.md"], brief: "Check the functional spec." });
    assert.match(optsSeen.brief, /AI-DLC stage rules/);
    assert.match(optsSeen.brief, /# Reviewer scope/);
    assert.match(optsSeen.brief, /Exempt: shared\.md/);
    assert.match(optsSeen.brief, /Tool allowlist: Read, Grep, Glob, view_image/);
    assert.match(optsSeen.brief, /Check the functional spec/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
