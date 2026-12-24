import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import {
  carveOutReason, recursionCapFor, mapSettledToStopInput, evaluateContinuation, createSettledRunHandler,
} from "../extensions/adapters/continuation.ts";

function setup(state) {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cont-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  if (state) writeFileSync(paths.stateFile, state);
  return dir;
}

const workingState = `# AI-DLC State Tracking

## Project Information
- **Project**: Cont Demo

## Stage Progress
### INCEPTION PHASE
- [-] requirements-analysis — EXECUTE
`;
const awaitingState = `# AI-DLC State Tracking

## Project Information
- **Project**: Cont Demo

## Stage Progress
### INCEPTION PHASE
- [?] requirements-analysis — EXECUTE
`;

const blockingRunner = () => ({ exitCode: 0, stdout: JSON.stringify({ decision: "block", reason: "AI-DLC is carrying on with requirements-analysis." }), stderr: "" });
const allowRunner = () => ({ exitCode: 0, stdout: JSON.stringify({ decision: "allow" }), stderr: "" });

test("settled non-aborted run with pending work continues", () => {
  const dir = setup(workingState);
  try {
    const verdict = evaluateContinuation({ type: "agent_settled", sessionId: "s1", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
    assert.equal(verdict.continue, true);
    assert.equal(verdict.decision, "block");
    assert.match(verdict.reason, /carrying on/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aborted settled run never continues", () => {
  const dir = setup(workingState);
  try {
    const verdict = evaluateContinuation({ type: "agent_settled", aborted: true, sessionId: "s1", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
    assert.equal(verdict.continue, false);
    assert.equal(verdict.carveOut, "aborted");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("turn_end and agent_end are not settled continuation seams", () => {
  const dir = setup(workingState);
  try {
    for (const type of ["turn_end", "agent_end"]) {
      const verdict = evaluateContinuation({ type, sessionId: "s1", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
      assert.equal(verdict.continue, false);
      assert.equal(verdict.carveOut, "not-settled-turn-end");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("awaiting-approval and revising carve out continuation", () => {
  const dir = setup(awaitingState);
  try {
    const awaiting = evaluateContinuation({ type: "agent_settled", sessionId: "s1", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
    assert.equal(awaiting.continue, false);
    assert.equal(awaiting.carveOut, "awaiting-approval");
    const revisingState = awaitingState.replace("[-]", "[R]").replace("[?]", "[R]");
    writeFileSync(join(dir, "aidlc/spaces/default/intents/demo-12345678/aidlc-state.md"), revisingState);
    const revising = evaluateContinuation({ type: "agent_settled", sessionId: "s1", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
    assert.equal(revising.carveOut, "revising");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("background, autonomy-choice, conversational and unattended carve-outs hold", () => {
  const dir = setup(workingState);
  try {
    for (const [event, expected] of [
      [{ type: "agent_settled", backgroundSubagent: true }, "background-subagent"],
      [{ type: "agent_settled", autonomyChoice: true }, "autonomy-choice"],
      [{ type: "agent_settled", conversational: true }, "conversational-stop"],
    ]) {
      const v = evaluateContinuation({ ...event, cwd: dir }, { projectDir: dir, hookRunner: blockingRunner });
      assert.equal(v.continue, false);
      assert.equal(v.carveOut, expected);
    }
    const unattended = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner, env: { AIDLC_UNATTENDED: "1" } });
    assert.equal(unattended.continue, false);
    assert.equal(unattended.carveOut, "unattended");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("interactive recursion cap 2 and autonomous cap 8 are enforced", () => {
  assert.equal(recursionCapFor({}), 2);
  assert.equal(recursionCapFor({ autonomous: true }), 8);
  const dir = setup(workingState);
  try {
    const below = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner, stopCount: 1 });
    assert.equal(below.continue, true);
    const capped = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner, stopCount: 2 });
    assert.equal(capped.continue, false);
    assert.equal(capped.reason, "recursion-cap");
    const autoBelow = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner, autonomous: true, stopCount: 7 });
    assert.equal(autoBelow.continue, true);
    const autoCapped = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: blockingRunner, autonomous: true, stopCount: 8 });
    assert.equal(autoCapped.continue, false);
    assert.equal(autoCapped.reason, "recursion-cap");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unknown directive kinds and diagnostic failure fail open", () => {
  const dir = setup(workingState);
  try {
    const unknownRunner = () => ({ exitCode: 1, stdout: "some diagnostic text", stderr: "diagnostic" });
    const v = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: unknownRunner });
    assert.equal(v.continue, false);
    const throwing = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: () => { throw new Error("boom"); } });
    assert.equal(throwing.continue, false);
    assert.equal(throwing.reason, "diagnostic-failure");
    const allow = evaluateContinuation({ type: "agent_settled", cwd: dir }, { projectDir: dir, hookRunner: allowRunner });
    assert.equal(allow.continue, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("settled handler ignores turn_end and resets counters per session", async () => {
  const dir = setup(workingState);
  try {
    const handler = createSettledRunHandler({ projectDir: dir, hookRunner: blockingRunner });
    const ignored = await handler({ type: "turn_end", sessionId: "s1" });
    assert.equal(ignored.continue, false);
    const first = await handler({ type: "agent_settled", sessionId: "s1" });
    assert.equal(first.continue, true);
    const second = await handler({ type: "agent_settled", sessionId: "s1" });
    assert.equal(second.continue, true);
    const third = await handler({ type: "agent_settled", sessionId: "s1" });
    assert.equal(third.continue, false);
    assert.equal(third.reason, "recursion-cap");
    handler.reset("s1");
    const again = await handler({ type: "agent_settled", sessionId: "s1" });
    assert.equal(again.continue, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mapSettledToStopInput maps stop_hook_active and transcript path", () => {
  const mapped = JSON.parse(mapSettledToStopInput({ type: "agent_settled", sessionId: "s9", transcript_path: "/tmp/t.jsonl", stopHookActive: 1 }, { projectDir: "/p" }));
  assert.equal(mapped.hook_event_name, "Stop");
  assert.equal(mapped.session_id, "s9");
  assert.equal(mapped.stop_hook_active, true);
  assert.equal(mapped.transcript_path, "/tmp/t.jsonl");
  assert.equal(mapped.cwd, "/p");
});
