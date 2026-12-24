import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { parseState, deriveStateFromDisk, mutateStateAuditFirst, readAuditShards } from "../extensions/adapters/state.ts";

function stateContent(stageLine = "- [-] requirements-analysis — EXECUTE") {
  return `# AI-DLC State Tracking

## Project Information
- **Project**: Demo Project
- **Project Type**: Greenfield
- **Scope**: feature
- **State Version**: 8

## Scope Configuration
- **Depth**: Standard
- **Test Strategy**: Standard

## Runtime State
- **Revision Count**: 2

## Stage Progress
### INCEPTION PHASE
- [x] workspace-scaffold — EXECUTE
- [x] workspace-detection — EXECUTE
${stageLine}
- [ ] units-generation — EXECUTE
- [S] market-research — SKIP: not needed
`;
}

test("parseState parses metadata, scope, stage checkboxes and active stage", () => {
  const parsed = parseState(stateContent());
  assert.equal(parsed.project, "Demo Project");
  assert.equal(parsed.projectType, "Greenfield");
  assert.equal(parsed.scope, "feature");
  assert.equal(parsed.revisionCount, 2);
  assert.equal(parsed.stageStatus["requirements-analysis"], "in-progress");
  assert.equal(parsed.stageStatus["workspace-scaffold"], "completed");
  assert.equal(parsed.stageStatus["market-research"], "skipped");
  assert.equal(parsed.stageStatus["units-generation"], "pending");
  assert.equal(parsed.activeStage, "requirements-analysis");
  assert.equal(parsed.activePhase, "inception");
  assert.deepEqual(parsed.completedStages, ["workspace-scaffold", "workspace-detection"]);
});

test("deriveStateFromDisk reads active intent record and reports missing state cleanly", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-state-disk-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    const before = deriveStateFromDisk(dir, { intent: "demo-12345678" });
    assert.equal(before.exists, false);
    writeFileSync(paths.stateFile, stateContent());
    const after = deriveStateFromDisk(dir, { intent: "demo-12345678" });
    assert.equal(after.exists, true);
    assert.equal(after.recordRoot, paths.intentRoot);
    assert.equal(after.statePath, paths.stateFile);
    assert.equal(after.parsed.scope, "feature");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mutateStateAuditFirst appends audit row before mutating state", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-state-mutate-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, stateContent());
    let auditSeenDuringMutate = false;
    const result = mutateStateAuditFirst(dir, {
      event: "SESSION_STARTED",
      fields: { Source: "startup" },
      intent,
      mutate(current, audit) {
        assert.ok(audit.timestamp);
        const rows = readAuditShards(dir, { intent });
        assert.ok(rows.some((r) => r.event === "SESSION_STARTED"));
        auditSeenDuringMutate = true;
        assert.equal(current, stateContent());
        return current.replace("## Stage Progress", "## Stage Progress\n");
      },
    });
    assert.equal(auditSeenDuringMutate, true);
    assert.equal(result.audit.event, "SESSION_STARTED");
    assert.equal(result.mutated, true);
    assert.match(readFileSync(paths.stateFile, "utf8"), /## Stage Progress\n\n### INCEPTION/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mutateStateAuditFirst leaves state unchanged when mutate throws after audit", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-state-throw-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, stateContent());
    assert.throws(() => mutateStateAuditFirst(dir, {
      event: "SESSION_STARTED",
      fields: { Source: "startup" },
      intent,
      mutate() { throw new Error("boom"); },
    }), /boom/);
    assert.equal(readFileSync(paths.stateFile, "utf8"), stateContent());
    assert.ok(readAuditShards(dir, { intent }).some((r) => r.event === "SESSION_STARTED"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
