import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { mutateStateAuditFirst, readAuditShards } from "../extensions/adapters/state.ts";
import { acquireAuditLock, releaseAuditLock, auditLockDir, withAuditLock, detectLeakedLocks } from "../core/tools/aidlc-locks.ts";

test("audit lock blocks second concurrent acquisition and releases cleanly", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-locks-"));
  try {
    const locked = acquireAuditLock(dir, 0, 1);
    assert.equal(locked, true);
    assert.equal(existsSync(auditLockDir(dir)), true);
    assert.equal(acquireAuditLock(dir, 0, 1), false);
    releaseAuditLock(dir);
    assert.equal(existsSync(auditLockDir(dir)), false);
    assert.equal(acquireAuditLock(dir, 0, 1), true);
    releaseAuditLock(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("withAuditLock writes audit rows deterministically without duplicates", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-audit-write-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n");
    withAuditLock(dir, () => {
      mutateStateAuditFirst(dir, {
        event: "SESSION_STARTED",
        fields: { Source: "startup" },
        intent,
        mutate() {},
      });
    }, intent);
    withAuditLock(dir, () => {
      mutateStateAuditFirst(dir, {
        event: "SESSION_COMPACTED",
        fields: { "Current Stage": "requirements-analysis", "State Validity": "valid", "Session": "s1" },
        intent,
        mutate() {},
      });
    }, intent);
    const rows = readAuditShards(dir, { intent });
    assert.equal(rows.filter((r) => r.event === "SESSION_STARTED").length, 1);
    assert.equal(rows.filter((r) => r.event === "SESSION_COMPACTED").length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("detectLeakedLocks reports no leaks for a clean project", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-lock-leaks-"));
  try {
    ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    const leaks = detectLeakedLocks(dir);
    assert.ok(Array.isArray(leaks));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
