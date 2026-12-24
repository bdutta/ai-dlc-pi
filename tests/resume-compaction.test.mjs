import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import { createSessionAdapter } from "../extensions/adapters/session.ts";

const STATE = `# AI-DLC State Tracking

## Project Information
- **Project**: Resume Demo
- **Project Type**: Greenfield
- **Scope**: feature

## Stage Progress
### INCEPTION PHASE
- [-] requirements-analysis — EXECUTE
- [ ] units-generation — EXECUTE
`;

test("fresh session instance re-derives identical state and routing from disk", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-resume-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, STATE);
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const a = createSessionAdapter({ intent, env });
    const startA = a.onSessionStart({ projectDir: dir, sessionId: "s1" });
    const routeA = a.routeForSession({ projectDir: dir, sessionId: "s1" });

    const b = createSessionAdapter({ intent, env });
    const startB = b.onSessionStart({ projectDir: dir, sessionId: "s2" });
    const routeB = b.routeForSession({ projectDir: dir, sessionId: "s2" });

    assert.equal(startA.state.exists, true);
    assert.deepEqual(startA.state.parsed, startB.state.parsed);
    assert.deepEqual(routeA.directive, routeB.directive);
    assert.equal(routeA.raw, routeB.raw);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("compaction records SESSION_COMPACTED once even on retry and keeps position", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-compact-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, STATE);
    const session = createSessionAdapter({ intent });
    const before = session.onSessionStart({ projectDir: dir, sessionId: "s1" });
    const first = session.onCompaction({ projectDir: dir, sessionId: "s1" });
    const second = session.onCompaction({ projectDir: dir, sessionId: "s1" });
    const rows = readAuditShards(dir, { intent }).filter((r) => r.event === "SESSION_COMPACTED");
    assert.equal(rows.length, 1);
    assert.deepEqual(first.state.parsed, before.state.parsed);
    assert.deepEqual(second.state.parsed, before.state.parsed);
    assert.equal(first.state.parsed.activeStage, "requirements-analysis");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("session shutdown is best-effort and records SESSION_ENDED when state exists", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-shutdown-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, STATE);
    const session = createSessionAdapter({ intent });
    session.onSessionShutdown({ projectDir: dir, sessionId: "s1", reason: "exit" });
    const rows = readAuditShards(dir, { intent }).filter((r) => r.event === "SESSION_ENDED");
    assert.equal(rows.length, 1);
    assert.match(rows[0].block, /\*\*Reason\*\*: exit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
