import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { recordHumanTurn } from "../extensions/adapters/human-turn.ts";
import { validateApproval, requireRecordedApproval, messageFingerprint } from "../extensions/adapters/approval.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-approval-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [?] requirements-analysis — EXECUTE\n");
  return dir;
}

test("recorded human-turn approval is accepted with message/fingerprint evidence", () => {
  const dir = setup();
  try {
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve" });
    const fp = messageFingerprint(rec.message);
    const ok = validateApproval(dir, { messageId: rec.messageId, stage: "requirements-analysis", words: "Approve", expectedFingerprint: fp });
    assert.equal(ok.ok, true);
    assert.equal(ok.messageId, rec.messageId);
    assert.ok(ok.auditRow.block.includes("HUMAN_TURN"));
    assert.doesNotThrow(() => requireRecordedApproval(dir, { messageId: rec.messageId, expectedFingerprint: fp }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("missing, unknown, malformed, command-only, host, and unlogged messages are rejected", () => {
  const dir = setup();
  try {
    assert.equal(validateApproval(dir, {}).code, "missing-message-id");
    assert.equal(validateApproval(dir, { messageId: "not-hex" }).code, "invalid-message-id");
    assert.equal(validateApproval(dir, { messageId: "deadbeef" }).code, "unknown-message");
    const cmd = recordHumanTurn(dir, { sessionId: "s1", prompt: "/aidlc --resume" });
    assert.equal(validateApproval(dir, { messageId: cmd.messageId }).code, "not-reply");
    const ok = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve" });
    const host = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve", hostGenerated: true });
    assert.equal(validateApproval(dir, { messageId: host.messageId ?? "deadbeef" }).ok, false);
    assert.equal(validateApproval(dir, { messageId: ok.messageId, words: "Reject" }).code, "words-mismatch");
    assert.equal(validateApproval(dir, { messageId: ok.messageId, expectedFingerprint: "0".repeat(64) }).code, "fingerprint-mismatch");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("model-fabricated approval phrase without message id or record is rejected", () => {
  const dir = setup();
  try {
    const fabricated = validateApproval(dir, { messageId: undefined, words: "Approved by user", stage: "requirements-analysis" });
    assert.equal(fabricated.ok, false);
    assert.equal(fabricated.code, "missing-message-id");
    assert.throws(() => requireRecordedApproval(dir, { messageId: "deadbeef" }), /Approval refused \(unknown-message\)/);
    assert.throws(() => requireRecordedApproval(dir, {}), /Approval refused \(missing-message-id\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
