import { createHash } from "node:crypto";
import { isMessageId, readMessage, type StoredMessage } from "../../core/tools/aidlc-message-store.ts";
import { readAuditShards } from "./state.ts";

export interface ApprovalRequest {
  messageId?: string;
  stage?: string;
  words?: string;
  expectedFingerprint?: string;
  requireMessage?: boolean;
}

export interface ApprovalValidation {
  ok: boolean;
  code?: string;
  reason?: string;
  messageId?: string;
  message?: StoredMessage;
  auditRow?: { block: string; event: string | null; file: string; index: number };
}

export function messageFingerprint(message: Pick<StoredMessage, "text" | "words">): string {
  const text = typeof message.words === "string" ? message.words : String(message.text ?? "");
  return createHash("sha256").update(text).digest("hex");
}

export function validateApproval(projectDir: string, request: ApprovalRequest, opts: { intent?: string; space?: string } = {}): ApprovalValidation {
  const messageId = request.messageId;
  if (!messageId) {
    return { ok: false, code: "missing-message-id", reason: "Approval requires a recorded human message id; model prose or an unattributed phrase is not approval." };
  }
  if (!isMessageId(messageId)) {
    return { ok: false, code: "invalid-message-id", reason: `Message id "${messageId}" is not a valid 8-hex message record id.` };
  }
  const message = readMessage(projectDir, messageId);
  if (!message) {
    return { ok: false, code: "unknown-message", reason: `No recorded human message "${messageId}" exists.` };
  }
  const rows = readAuditShards(projectDir, { intent: opts.intent, space: opts.space });
  const humanTurn = rows.find((row) => row.event === "HUMAN_TURN" && row.block.includes(`**Message Id**: ${messageId}`));
  if (!humanTurn) {
    return { ok: false, code: "not-human-turn", reason: `Message "${messageId}" is not backed by a recorded HUMAN_TURN row.` };
  }
  if (/\*\*Source\*\*:\s*(host|system)/i.test(humanTurn.block) || /\*\*Reply\*\*:\s*command/i.test(humanTurn.block)) {
    return { ok: false, code: "not-reply", reason: `Message "${messageId}" is a host turn or command-only line, not an approval reply.` };
  }
  if (request.words !== undefined) {
    const stored = typeof message.words === "string" ? message.words : String(message.text ?? "");
    if (stored !== request.words) {
      return { ok: false, code: "words-mismatch", reason: "Approval words do not match the recorded human message." };
    }
  }
  if (request.expectedFingerprint !== undefined && messageFingerprint(message) !== request.expectedFingerprint) {
    return { ok: false, code: "fingerprint-mismatch", reason: "Approval fingerprint does not match the recorded human message." };
  }
  return { ok: true, messageId, message, auditRow: humanTurn };
}

export function requireRecordedApproval(projectDir: string, request: ApprovalRequest, opts: { intent?: string; space?: string } = {}): ApprovalValidation {
  const result = validateApproval(projectDir, request, opts);
  if (!result.ok) throw new Error(`Approval refused (${result.code}): ${result.reason}`);
  return result;
}
