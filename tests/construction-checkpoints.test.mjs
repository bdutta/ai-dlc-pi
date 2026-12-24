import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import {
  checkpointPolicyEnabledForState, resolveCheckpoint, verifyCheckpointArtifacts,
  evaluateCheckpointOutcome, formatHaltAndAsk,
} from "../extensions/adapters/construction.ts";

const enabledState = `# State\n\n## Scope Configuration\n- **Construction Checkpoints**: enabled\n- **Walking Skeleton**: always\n`;
const disabledState = `# State\n\n## Scope Configuration\n- **Construction Checkpoints**: disabled\n`;

test("checkpoint policy toggle and checkpoint resolution", () => {
  assert.equal(checkpointPolicyEnabledForState(enabledState), true);
  assert.equal(checkpointPolicyEnabledForState(disabledState), false);
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cp-"));
  try {
    const skeleton = resolveCheckpoint({ projectDir: dir, stateContent: enabledState, units: ["unit-a", "unit-b"], unit: "unit-a", stage: "code-generation" });
    assert.equal(skeleton.kind, "skeleton");
    assert.deepEqual(skeleton.gates, ["skeleton-checkpoint"]);
    assert.equal(skeleton.requiresApproval, true);
    const unit = resolveCheckpoint({ projectDir: dir, stateContent: enabledState, units: ["unit-a", "unit-b"], unit: "unit-b", stage: "code-generation" });
    assert.equal(unit.kind, "unit");
    assert.ok(unit.gates.includes("unit-checkpoint"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("checkpoint outcome halts on failed verification or missing approval, never auto-approves", () => {
  const checkpoint = { kind: "unit", unit: "unit-a", stage: "code-generation", gates: ["unit-checkpoint"], requiresApproval: true };
  const failedVerify = evaluateCheckpointOutcome({ checkpoint, approval: { ok: true }, verification: { ok: false, missing: ["spec.md"] } });
  assert.equal(failedVerify.ok, false);
  assert.equal(failedVerify.haltAndAsk, true);
  assert.equal(failedVerify.autoApproved, false);
  assert.match(failedVerify.reason, /verification failed/);
  const missingApproval = evaluateCheckpointOutcome({ checkpoint, verification: { ok: true } });
  assert.equal(missingApproval.ok, false);
  assert.equal(missingApproval.haltAndAsk, true);
  const fabricated = evaluateCheckpointOutcome({ checkpoint, approval: { ok: false, reason: "unknown message" }, verification: { ok: true } });
  assert.equal(fabricated.haltAndAsk, true);
  const approved = evaluateCheckpointOutcome({ checkpoint, approval: { ok: true }, verification: { ok: true } });
  assert.equal(approved.ok, true);
  assert.equal(approved.haltAndAsk, false);
  assert.match(formatHaltAndAsk(checkpoint, ["missing spec.md"]), /Ask the person how to proceed/);
});

test("verifyCheckpointArtifacts requires existing non-empty artifacts", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cp-art-"));
  try {
    const empty = join(dir, "empty.md");
    const good = join(dir, "good.md");
    writeFileSync(empty, "");
    writeFileSync(good, "content");
    const r1 = verifyCheckpointArtifacts({ projectDir: dir, checkpoint: { kind: "unit", unit: "u", stage: "s", gates: [], requiresApproval: true }, artifacts: [good] });
    assert.equal(r1.ok, true);
    const r2 = verifyCheckpointArtifacts({ projectDir: dir, checkpoint: { kind: "unit", unit: "u", stage: "s", gates: [], requiresApproval: true }, artifacts: [good, empty, join(dir, "missing.md")] });
    assert.equal(r2.ok, false);
    assert.deepEqual(r2.missing, [empty, join(dir, "missing.md")]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
