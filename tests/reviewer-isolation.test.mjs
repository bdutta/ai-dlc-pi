import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import { buildReviewerDispatchRecord, assertReviewerIsolation, createReviewerDispatcher } from "../extensions/adapters/reviewer-dispatch.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-reviewer-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] code-generation — EXECUTE\n");
  return dir;
}

test("reviewer dispatch record and isolation assertion reject sibling/write tools", () => {
  const record = buildReviewerDispatchRecord({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", exempt: ["shared.md"] });
  assert.deepEqual(record, { reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", exempt: ["shared.md"] });
  assert.doesNotThrow(() => assertReviewerIsolation({ dispatch: record, toolAllowlist: ["Read", "Grep"], cwd: "/p/reviewer-scope/unit-a" }));
  assert.throws(() => assertReviewerIsolation({ dispatch: record, toolAllowlist: ["Read", "Write"], cwd: "/p/reviewer-scope/unit-a" }), /cannot include mutation/);
  assert.throws(() => assertReviewerIsolation({ dispatch: record, toolAllowlist: ["Read"], cwd: "/p/reviewer-scope/unit-a", requestedPath: "/p/construction/unit-b/spec.md", siblingUnits: ["unit-a", "unit-b"] }), /sibling unit "unit-b"/);
  assert.throws(() => assertReviewerIsolation({ dispatch: record, toolAllowlist: ["Read"], cwd: "/p/reviewer-scope/unit-a", requestedPath: "/p/construction/unit-b/spec.md" }), /outside reviewer unit "unit-a"/);
  assert.doesNotThrow(() => assertReviewerIsolation({ dispatch: record, toolAllowlist: ["Read"], cwd: "/p/reviewer-scope/unit-a", requestedPath: "/p/shared.md", siblingUnits: ["unit-a", "unit-b"] }));
});

test("reviewer child session receives scoped cwd/allowlist and parent records ordering", async () => {
  const dir = setup();
  try {
    let seenOpts = null;
    let dispatchBeforeSpawn = false;
    const host = {
      async newSession(opts) {
        seenOpts = opts;
        const rows = readAuditShards(dir);
        dispatchBeforeSpawn = rows.some((r) => r.event === "SUBAGENT_DISPATCHED" && r.block.includes(`**Receipt**: ${opts.receiptId}`));
        return { ok: true, observed: true, verdict: "READY" };
      },
    };
    const rd = createReviewerDispatcher({ host, projectDir: dir, sessionId: "s1" });
    const out = await rd.dispatchReviewer({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", siblingUnits: ["unit-a", "unit-b"] });
    assert.equal(dispatchBeforeSpawn, true);
    assert.deepEqual(seenOpts.toolAllowlist, ["Read", "Grep", "Glob", "view_image"]);
    assert.ok(!seenOpts.toolAllowlist.includes("Write"));
    assert.match(seenOpts.cwd, /reviewer-scope\/unit-a$/);
    assert.deepEqual(seenOpts.dispatchRecord, { reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", exempt: [] });
    assert.equal(out.parentObserved, true);
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Outcome**: completed")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("child self-reported completion is rejected until parent observes result", async () => {
  const dir = setup();
  try {
    const host = { async newSession() { return { selfReported: true }; } };
    const rd = createReviewerDispatcher({ host, projectDir: dir, sessionId: "s1" });
    const out = await rd.dispatchReviewer({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design" });
    assert.equal(out.result.result.status, "failed");
    assert.match(out.result.result.error, /self-reported completion/);
    const rows = readAuditShards(dir);
    assert.ok(rows.some((r) => r.event === "SUBAGENT_COMPLETED" && r.block.includes("**Outcome**: failed")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
