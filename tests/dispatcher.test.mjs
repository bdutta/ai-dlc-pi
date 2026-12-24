import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import { resolveDepthBudget, synthesizeBrief, createChildSessionDispatcher } from "../extensions/adapters/dispatcher.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-dispatch-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] requirements-analysis — EXECUTE\n");
  return dir;
}

test("depth budget caps below host max 8", () => {
  assert.equal(resolveDepthBudget({ parentDepth: 0 }).nextDepth, 1);
  assert.equal(resolveDepthBudget({ parentDepth: 3 }).nextDepth, 4);
  assert.throws(() => resolveDepthBudget({ parentDepth: 4 }), /budget exceeded/);
  assert.throws(() => resolveDepthBudget({ parentDepth: 0, maxDepth: 7, requestedDepth: 8 }), /budget exceeded/);
});

test("synthesizeBrief includes rules and delivery proof", () => {
  const dir = setup();
  try {
    const out = synthesizeBrief({ directive: { mode: "subagent" }, stageSlug: "requirements-analysis", agentSlug: "aidlc-product-agent", projectDir: dir, sessionId: "s1" });
    assert.match(out.brief, /AI-DLC stage rules/);
    assert.equal(out.rulesProof.delivered, true);
    assert.match(out.rulesProof.digest, /^[0-9a-f]{64}$/);
    assert.ok(out.ruleSources.length >= 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("dispatch records receipt before spawn and completion after observed result", async () => {
  const dir = setup();
  try {
    let auditBeforeSpawn = false;
    const host = {
      async newSession(opts) {
        const rows = readAuditShards(dir);
        auditBeforeSpawn = rows.some((r) => r.event === "SUBAGENT_DISPATCHED" && r.block.includes(`**Receipt**: ${opts.receiptId}`));
        return { ok: true, childId: "c1" };
      },
    };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 1 });
    const res = await dispatcher.dispatch({ stage: "requirements-analysis", agent: "aidlc-product-agent", mode: "subagent", directive: { mode: "subagent", lead_agent: "aidlc-product-agent" } });
    assert.equal(res.status, "single");
    assert.equal(res.result.status, "completed");
    assert.equal(auditBeforeSpawn, true);
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SUBAGENT_DISPATCHED"));
    assert.ok(rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Outcome**: completed")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("retry/fallback succeeds after transient failure and fails after max attempts", async () => {
  const dir = setup();
  try {
    let calls = 0;
    const host = { async newSession() { calls++; if (calls === 1) throw new Error("transient"); return { ok: true }; } };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 2 });
    const res = await dispatcher.dispatch({ stage: "requirements-analysis", agent: "aidlc-product-agent", mode: "subagent", directive: {} });
    assert.equal(res.result.status, "completed");
    assert.equal(res.result.attempts, 2);
    const failHost = { async newSession() { throw new Error("always"); } };
    const failing = createChildSessionDispatcher({ host: failHost, projectDir: dir, sessionId: "s1", maxAttempts: 2 });
    const failed = await failing.dispatch({ stage: "requirements-analysis", agent: "aidlc-product-agent", mode: "subagent", directive: {} });
    assert.equal(failed.result.status, "failed");
    assert.equal(failed.result.attempts, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("pipeline dispatches links in order and mob dispatches support agents", async () => {
  const dir = setup();
  try {
    const order = [];
    const host = { async newSession(opts) { order.push(opts.metadata.link ?? opts.metadata.agent); if (order.includes("link1") && !order.includes("link2") && opts.metadata.link === "link2") { /* order tracked */ } return { ok: true }; } };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 1 });
    const pipeline = await dispatcher.dispatch({
      stage: "reverse-engineering", agent: "aidlc-developer-agent", mode: "pipeline",
      directive: { mode: "pipeline", lead_agent: "aidlc-developer-agent", pipeline: { record: [{ link: "link1", command: "x" }, { link: "link2", command: "y" }] } },
    });
    assert.equal(pipeline.status, "completed");
    assert.equal(pipeline.results.length, 2);
    assert.deepEqual(order.slice(0, 2), ["link1", "link2"]);
    order.length = 0;
    await dispatcher.dispatch({ stage: "user-stories", agent: "aidlc-product-agent", mode: "mob", directive: { mode: "mob", support_agents: ["aidlc-product-agent", "aidlc-architect-agent"] } });
    assert.deepEqual(order, ["aidlc-product-agent", "aidlc-architect-agent"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
