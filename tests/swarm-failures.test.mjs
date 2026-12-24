import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import { runSwarmBatches } from "../extensions/adapters/swarm.ts";

const DAG_DOC = "```yaml\nunits:\n  - name: a\n    kind: service\n    depends_on: []\n  - name: b\n    kind: service\n    depends_on: []\n  - name: c\n    kind: service\n    depends_on: [a]\n```\n";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-swarm-fail-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] code-generation — EXECUTE\n");
  return dir;
}

test("failed Unit isolates siblings, blocks dependents, records failure and does not mark complete", async () => {
  const dir = setup();
  try {
    const calls = [];
    const dispatcher = { async dispatchOne(req) { calls.push(req.unit); return req.unit === "a" ? { status: "failed", error: "boom" } : { status: "completed" }; } };
    const res = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: DAG_DOC, dispatcher, maxParallel: 2, depthBudget: { maxDepth: 4 } });
    assert.equal(res.ok, false);
    assert.equal(res.halted, true);
    const batch1 = res.batches[0];
    assert.equal(batch1.status, "halted");
    assert.equal(batch1.failedUnit, "a");
    assert.match(batch1.halted.message, /halted/);
    assert.ok(calls.includes("a"));
    assert.ok(calls.includes("b"), "sibling unit b should still be dispatched");
    assert.ok(!calls.includes("c"), "dependent unit c must not be dispatched");
    assert.ok(batch1.results.some((r) => r.unit === "b" && r.status === "completed"));
    assert.ok(!batch1.results.some((r) => r.unit === "a" && r.status === "completed"));
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SWARM_UNIT_FAILED" && r.block.includes("**Unit**: a")));
    assert.ok(rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Unit**: b") && r.block.includes("**Outcome**: completed")));
    assert.ok(!rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Unit**: a") && r.block.includes("**Outcome**: completed")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("serial fallback order when maxParallel=1", async () => {
  const dir = setup();
  try {
    const calls = [];
    const dispatcher = { async dispatchOne(req) { calls.push(req.unit); return { status: "completed" }; } };
    const res = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: DAG_DOC, dispatcher, maxParallel: 1, fallbackToSerial: true });
    assert.equal(res.ok, true);
    assert.deepEqual(calls, ["a", "b", "c"]);
    assert.equal(res.serialFallback, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
