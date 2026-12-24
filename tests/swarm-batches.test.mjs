import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import {
  parseUnitDagFromDocument, computeReadyBatches, resolveSwarmBatchCheckpoint,
  approveSwarmBatchCheckpoint, rejectSwarmBatchCheckpoint, runSwarmBatches,
} from "../extensions/adapters/swarm.ts";

const DAG_DOC = "```yaml\nunits:\n  - name: alpha\n    kind: service\n    depends_on: []\n  - name: beta\n    kind: service\n    depends_on: [alpha]\n  - name: gamma\n    kind: service\n    depends_on: [beta]\n  - name: delta\n    kind: spec\n    depends_on: []\n```\n";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-swarm-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] code-generation — EXECUTE\n");
  return dir;
}

test("parseUnitDag computes dependency batches and rejects malformed/cyclic DAG", () => {
  const parsed = parseUnitDagFromDocument(DAG_DOC);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.batches, [["alpha", "delta"], ["beta"], ["gamma"]]);
  assert.equal(parseUnitDagFromDocument("no block").ok, false);
  const cyclic = "```yaml\nunits:\n  - name: a\n    kind: service\n    depends_on: [b]\n  - name: b\n    kind: service\n    depends_on: [a]\n```\n";
  const c = parseUnitDagFromDocument(cyclic);
  assert.equal(c.ok, false);
  assert.equal(c.reason, "cyclic");
});

test("runSwarmBatches dispatches batches in dependency order bounded by maxParallel with batch receipts", async () => {
  const dir = setup();
  try {
    const calls = [];
    const dispatcher = { async dispatchOne(req) { calls.push(req.unit); return { status: "completed" }; } };
    const res = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: DAG_DOC, dispatcher, maxParallel: 2, depthBudget: { maxDepth: 4 } });
    assert.equal(res.ok, true);
    assert.deepEqual(calls, ["alpha", "delta", "beta", "gamma"]);
    assert.equal(res.batches.length, 3);
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SWARM_STARTED" && r.block.includes("**Batch**: 1")));
    assert.ok(rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Unit**: alpha")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("batch checkpoints approve/reject/ask semantics and receipts", () => {
  const dir = setup();
  try {
    const approve = approveSwarmBatchCheckpoint(dir, { batch: 1, units: ["alpha"], session: "s1" });
    assert.equal(approve.action, "approved");
    const reject = rejectSwarmBatchCheckpoint(dir, { batch: 2, units: ["beta"], session: "s1" });
    assert.equal(reject.action, "rejected");
    const ask = resolveSwarmBatchCheckpoint({ projectDir: dir, batch: 3, units: ["gamma"] });
    assert.equal(ask.action, "ask");
    assert.equal(ask.human_required, true);
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SWARM_STARTED" && r.block.includes("**Decision**: approved")));
    assert.ok(rows.some((r) => r.event === "SWARM_UNIT_FAILED" && r.block.includes("**Reason**: batch-rejected")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("runSwarmBatches stops at ask/reject checkpoint decision", async () => {
  const dir = setup();
  try {
    const calls = [];
    const dispatcher = { async dispatchOne(req) { calls.push(req.unit); return { status: "completed" }; } };
    const ask = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: DAG_DOC, dispatcher, checkpointPolicy: true, checkpointDecisions: ["ask"] });
    assert.equal(ask.ok, false);
    assert.equal(ask.waiting, true);
    assert.equal(calls.length, 0);
    const rej = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: DAG_DOC, dispatcher, checkpointPolicy: true, checkpointDecisions: ["approved", "rejected"] });
    assert.equal(rej.ok, false);
    assert.equal(rej.halted, true);
    assert.deepEqual(calls, ["alpha", "delta"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
