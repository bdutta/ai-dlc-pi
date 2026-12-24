import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ensureWorkspaceTree, workspacePaths, workspaceRoot, readActiveSpace, readActiveIntent, resolveRecordRoot,
} from "../extensions/adapters/workspace.ts";

test("workspace tree layout and cursors resolve upstream paths", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-ws-layout-"));
  try {
    assert.equal(workspaceRoot(dir), join(dir, "aidlc"));
    const paths = ensureWorkspaceTree(dir, { intent: "20260101-demo-abcd1234" });
    assert.equal(paths.activeSpacePointer, join(dir, "aidlc/active-space"));
    assert.equal(readActiveSpace(dir), "default");
    assert.equal(readFileSync(paths.activeSpacePointer, "utf8").trim(), "default");
    assert.equal(paths.intentRoot, join(dir, "aidlc/spaces/default/intents/20260101-demo-abcd1234"));
    assert.equal(readActiveIntent(dir), "20260101-demo-abcd1234");
    assert.equal(paths.stateFile, join(paths.intentRoot, "aidlc-state.md"));
    assert.equal(paths.auditDir, join(paths.intentRoot, "audit"));
    assert.ok(existsSync(paths.auditDir));
    assert.ok(existsSync(join(dir, "aidlc/.aidlc-engine/.gitignore")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensureWorkspaceTree is idempotent and preserves existing cursors", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-ws-idem-"));
  try {
    mkdirSync(join(dir, "aidlc"), { recursive: true });
    writeFileSync(join(dir, "aidlc/active-space"), "team-a\n");
    mkdirSync(join(dir, "aidlc/spaces/team-a/intents/keep-me"), { recursive: true });
    writeFileSync(join(dir, "aidlc/spaces/team-a/intents/active-intent"), "keep-me\n");
    const paths = ensureWorkspaceTree(dir, { intent: "new-one" });
    assert.equal(readActiveSpace(dir), "team-a");
    assert.equal(readActiveIntent(dir, "team-a"), "keep-me");
    assert.equal(paths.spaceRoot, join(dir, "aidlc/spaces/team-a"));
    assert.ok(existsSync(join(dir, "aidlc/spaces/team-a/intents/keep-me")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("fresh workspace resolves no active intent and creates no state file", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-ws-fresh-"));
  try {
    const paths = workspacePaths(dir);
    assert.equal(paths.intentRoot, null);
    assert.equal(paths.stateFile, null);
    assert.equal(resolveRecordRoot(dir), null);
    assert.equal(existsSync(join(dir, "aidlc/spaces/default/intents/aidlc-state.md")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("synthetic intent record layout resolves state and audit paths", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-ws-record-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    writeFileSync(paths.stateFile, "# State\n");
    writeFileSync(join(paths.auditDir, "shard.md"), "audit\n");
    const resolved = workspacePaths(dir, { intent: "demo-12345678" });
    assert.equal(readFileSync(resolved.stateFile, "utf8"), "# State\n");
    assert.ok(existsSync(join(resolved.auditDir, "shard.md")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
