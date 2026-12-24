import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { recordHumanTurn } from "../extensions/adapters/human-turn.ts";
import {
  parseConstructionSettings, orderConstructionUnits, classifyWalkingSkeletonStance,
  resolveWalkingSkeletonGate, createUnitApproval, verifyUnitApproval, requireUnitPlanApproval,
} from "../extensions/adapters/construction.ts";

function setup(state = "# State\n\n## Stage Progress\n- [?] code-generation — EXECUTE\n") {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-construction-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, state);
  return { dir, paths };
}

const stateWithSettings = `# State

## Scope Configuration
- **Construction Iteration**: unit-major
- **Construction Checkpoints**: enabled
- **Construction Execution**: swarm

## Stage Progress
- [?] code-generation — EXECUTE
`;

test("parseConstructionSettings reads iteration/checkpoints/execution", () => {
  const s = parseConstructionSettings(stateWithSettings);
  assert.equal(s.iteration, "unit-major");
  assert.equal(s.checkpoints, true);
  assert.equal(s.execution, "swarm");
  const stageMajor = parseConstructionSettings(stateWithSettings.replace("unit-major", "stage-major").replace("swarm", "serial"));
  assert.equal(stageMajor.iteration, "stage-major");
  assert.equal(stageMajor.execution, "serial");
});

test("orderConstructionUnits differs for unit-major and stage-major", () => {
  const units = ["unit-a", "unit-b"];
  const stages = ["functional-design", "code-generation"];
  assert.deepEqual(orderConstructionUnits({ units, stages, iteration: "unit-major" }), [
    { unit: "unit-a", stage: "functional-design" }, { unit: "unit-a", stage: "code-generation" },
    { unit: "unit-b", stage: "functional-design" }, { unit: "unit-b", stage: "code-generation" },
  ]);
  assert.deepEqual(orderConstructionUnits({ units, stages, iteration: "stage-major" }), [
    { unit: "unit-a", stage: "functional-design" }, { unit: "unit-b", stage: "functional-design" },
    { unit: "unit-a", stage: "code-generation" }, { unit: "unit-b", stage: "code-generation" },
  ]);
});

test("per-Unit Plan Approval requires non-empty plan and recorded human approval", () => {
  const { dir, paths } = setup();
  try {
    const planPath = join(paths.intentRoot, "construction/unit-a/code-generation/code-generation-plan.md");
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve plan" });
    const missing = createUnitApproval({ projectDir: dir, unit: "unit-a", stage: "code-generation", planPath, approval: { messageId: rec.messageId } });
    assert.equal(missing.ok, false);
    assert.equal(missing.code, "missing-plan");
    mkdirSync(join(planPath, ".."), { recursive: true });
    writeFileSync(planPath, "# Plan\n");
    const fabricated = createUnitApproval({ projectDir: dir, unit: "unit-a", stage: "code-generation", planPath, approval: { messageId: "deadbeef" } });
    assert.equal(fabricated.ok, false);
    assert.equal(fabricated.code, "unknown-message");
    const ok = verifyUnitApproval({ projectDir: dir, unit: "unit-a", stage: "code-generation", planPath, approval: { messageId: rec.messageId, words: "Approve plan" } });
    assert.equal(ok.ok, true);
    assert.doesNotThrow(() => requireUnitPlanApproval({ projectDir: dir, unit: "unit-a", stage: "code-generation", planPath, approval: { messageId: rec.messageId } }));
    assert.throws(() => requireUnitPlanApproval({ projectDir: dir, unit: "unit-a", stage: "code-generation", planPath, approval: {} }), /Plan Approval refused/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("walking-skeleton stance classification and unresolved gate resolution", () => {
  assert.equal(classifyWalkingSkeletonStance("## Walking Skeleton\nWe always build one for every greenfield feature."), "on");
  assert.equal(classifyWalkingSkeletonStance("## Walking Skeleton\nWe never run a skeleton ceremony."), "off");
  assert.equal(classifyWalkingSkeletonStance("## Walking Skeleton\nScope-dependent: only for new services."), "scope-dependent");
  assert.equal(classifyWalkingSkeletonStance("## Walking Skeleton\n<!-- comment -->"), "scope-dependent");
  const { dir } = setup(`# State\n\n## Scope Configuration\n- **Depth**: Standard\n`);
  try {
    const res = resolveWalkingSkeletonGate({ gate: "unresolved" }, dir);
    assert.equal(res.stance, "scope-dependent");
    const org = join(dir, "aidlc/spaces/default/memory/org.md");
    mkdirSync(join(org, ".."), { recursive: true });
    writeFileSync(org, "## Walking Skeleton\nAlways build one.\n");
    const res2 = resolveWalkingSkeletonGate({ gate: "unresolved" }, dir);
    assert.equal(res2.stance, "on");
    assert.equal(res2.gate, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
