import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { appendAuditRow } from "../extensions/adapters/state.ts";
import { evaluateToolCallGuard, createToolCallGuardHandler, GUARD_MEMBERS } from "../extensions/adapters/guards.ts";

const codegenState = `# AI-DLC State Tracking

## Project Information
- **Project**: Guard Demo
- **Project Type**: Greenfield
- **Scope**: feature

## Stage Progress
### CONSTRUCTION PHASE
- [-] code-generation — EXECUTE
- [ ] build-and-test — EXECUTE
`;

function setupState(state, intent = "demo-12345678") {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-guards-"));
  const paths = ensureWorkspaceTree(dir, { intent });
  writeFileSync(paths.stateFile, state);
  return { dir, intent, paths };
}

test("state-transition guard blocks delegated lifecycle command via hook subprocess", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-guard-st-"));
  try {
    const event = {
      toolName: "Bash",
      toolInput: { command: "bun /opt/aidlc/tools/aidlc-state.ts advance --stage code-generation" },
      agent_type: "aidlc-developer-agent",
      session_id: "s1",
      cwd: dir,
    };
    const verdict = evaluateToolCallGuard(event, { projectDir: dir });
    const st = verdict.evaluated.find((r) => r.guard === "state-transition");
    assert.equal(st.evaluated, true);
    assert.equal(st.block, true);
    assert.match(verdict.reason, /Delegated agent/);
    assert.equal(verdict.block, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("plan-approval guard blocks write while plan approval is pending", async () => {
  const { dir, intent } = setupState(codegenState);
  try {
    const handler = createToolCallGuardHandler({ projectDir: dir });
    const verdict = await handler({ toolName: "Write", toolInput: { file_path: join(dir, "src/app.ts") }, cwd: dir }, { cwd: dir });
    assert.equal(verdict.block, true);
    assert.match(verdict.reason, /plan-approval/);
    const result = evaluateToolCallGuard({ toolName: "Write", toolInput: { file_path: "src/app.ts" } }, { projectDir: dir });
    assert.ok(result.refusals.some((r) => r.guard === "plan-approval"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("review-freeze guard blocks mutation of frozen reviewed artifact", () => {
  const state = `# AI-DLC State Tracking

## Project Information
- **Project**: Freeze Demo
- **Project Type**: Greenfield
- **Scope**: feature

## Stage Progress
### INCEPTION PHASE
- [?] requirements-analysis — EXECUTE
`;
  const { dir, intent } = setupState(state);
  try {
    appendAuditRow(dir, { event: "REVIEW_COMPLETED", fields: { "Stage": "requirements-analysis", "Verdict": "READY", "Reviewer": "aidlc-product-lead-agent" }, intent });
    const target = join(dir, "aidlc/spaces/default/intents", intent, "inception/requirements-analysis/requirements.md");
    const verdict = evaluateToolCallGuard({ toolName: "Write", toolInput: { file_path: target }, cwd: dir }, { projectDir: dir });
    assert.equal(verdict.block, true);
    assert.ok(verdict.refusals.some((r) => r.guard === "review-freeze"));
    assert.match(verdict.reason, /review-freeze/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reviewer-scope guard blocks sibling-unit access for reviewer dispatch", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-guard-rs-"));
  try {
    const event = {
      toolName: "Read",
      toolInput: { file_path: join(dir, "aidlc/spaces/default/intents/demo/construction/unit-b/functional-spec.md") },
      cwd: dir,
    };
    const verdict = evaluateToolCallGuard(event, {
      projectDir: dir,
      reviewerDispatch: { reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design", exempt: [] },
    });
    const rs = verdict.evaluated.find((r) => r.guard === "reviewer-scope");
    assert.equal(rs.block, true);
    assert.match(verdict.reason, /reviewer-scope/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("all four guard members evaluate even after an earlier refusal", () => {
  const { dir, intent } = setupState(codegenState);
  try {
    appendAuditRow(dir, { event: "REVIEW_COMPLETED", fields: { "Stage": "code-generation", "Verdict": "READY", "Reviewer": "aidlc-architecture-reviewer-agent" }, intent });
    const target = join(dir, "aidlc/spaces/default/intents", intent, "construction/code-generation/code-generation-plan.md");
    const verdict = evaluateToolCallGuard({
      toolName: "Write",
      toolInput: { file_path: target },
      cwd: dir,
    }, {
      projectDir: dir,
      reviewerDispatch: { reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "code-generation", exempt: [] },
    });
    assert.equal(verdict.evaluated.length, GUARD_MEMBERS.length);
    assert.equal(verdict.evaluated.every((r) => r.evaluated), true);
    assert.ok(verdict.refusals.length >= 2, `expected multiple refusals, got ${JSON.stringify(verdict.refusals)}`);
    assert.ok(verdict.refusals.some((r) => r.guard === "plan-approval"));
    assert.ok(verdict.refusals.some((r) => r.guard === "review-freeze"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
