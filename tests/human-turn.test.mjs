import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import { readMessage } from "../core/tools/aidlc-message-store.ts";
import { classifyPromptEvent, recordHumanTurn } from "../extensions/adapters/human-turn.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-human-turn-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] requirements-analysis — EXECUTE\n");
  return dir;
}

test("typed reply prompt mints upstream message record and HUMAN_TURN row", () => {
  const dir = setup();
  try {
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve plan" });
    assert.equal(rec.recorded, true);
    assert.match(rec.messageId, /^[0-9a-f]{8}$/);
    const stored = readMessage(dir, rec.messageId);
    assert.ok(stored);
    assert.equal(stored.words, "Approve plan");
    assert.equal(stored.session, "s1");
    assert.equal(stored.source, "prompt");
    assert.equal(rec.audit.event, "HUMAN_TURN");
    const rows = readAuditShards(dir);
    const row = rows.find((r) => r.event === "HUMAN_TURN");
    assert.ok(row);
    assert.ok(row.block.includes(`**Message Id**: ${rec.messageId}`));
    assert.ok(row.block.includes("**Origin**: person"));
    assert.ok(row.block.includes("**Source**: typed"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("command-only prompt is classified Reply: command", () => {
  const dir = setup();
  try {
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "/aidlc --resume" });
    assert.equal(rec.recorded, true);
    assert.equal(rec.classification.kind, "command-only");
    assert.equal(rec.classification.reply, "command");
    const row = readAuditShards(dir).find((r) => r.event === "HUMAN_TURN");
    assert.match(row.block, /\*\*Reply\*\*: command/);
    assert.equal(readMessage(dir, rec.messageId).words, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("host-generated and malformed prompts are ignored without records", () => {
  const dir = setup();
  try {
    for (const event of [
      { sessionId: "s1", prompt: "system injected", hostGenerated: true },
      { sessionId: "s1", prompt: "x", source: "host" },
      { sessionId: "s1", prompt: "y", promptSubmitted: false },
    ]) {
      const rec = recordHumanTurn(dir, event);
      assert.equal(rec.recorded, false);
      assert.equal(rec.classification.kind, "host-generated");
    }
    const empty = recordHumanTurn(dir, { sessionId: "s1", prompt: "   " });
    assert.equal(empty.recorded, false);
    assert.equal(readAuditShards(dir).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unattended and swarm suppression withhold authority", () => {
  const dir = setup();
  try {
    const unattended = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve" }, { env: { AIDLC_UNATTENDED: "1" } });
    assert.equal(unattended.recorded, false);
    assert.equal(unattended.classification.kind, "unattended-suppressed");
    const swarm = recordHumanTurn(dir, { sessionId: "s1", prompt: "brief", swarmWorktree: true });
    assert.equal(swarm.recorded, false);
    assert.equal(swarm.classification.kind, "swarm-suppressed");
    assert.equal(classifyPromptEvent({ prompt: "ok" }, null).kind, "typed");
    assert.equal(readAuditShards(dir).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("repeated prompt events create distinct message ids", () => {
  const dir = setup();
  try {
    const a = recordHumanTurn(dir, { sessionId: "s1", prompt: "first" });
    const b = recordHumanTurn(dir, { sessionId: "s1", prompt: "second" });
    assert.notEqual(a.messageId, b.messageId);
    assert.equal(readMessage(dir, a.messageId).text, "first");
    assert.equal(readMessage(dir, b.messageId).text, "second");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
