import { appendAuditRow, deriveStateFromDisk } from "./state.ts";
import { mintMessageId, saveMessage, type StoredMessage } from "../../core/tools/aidlc-message-store.ts";

export interface PromptEvent {
  type?: string;
  event?: string;
  sessionId?: string;
  session_id?: string;
  prompt?: string;
  userPrompt?: string;
  text?: string;
  message?: string;
  hostGenerated?: boolean;
  generated?: boolean;
  source?: string;
  promptSubmitted?: boolean;
  swarmWorktree?: boolean;
  [key: string]: unknown;
}

export interface PromptClassification {
  kind: "typed" | "command-only" | "host-generated" | "unattended-suppressed" | "swarm-suppressed" | "ignored";
  reply: "reply" | "command" | "none";
  text: string;
  sessionId: string | null;
  reason?: string;
}

export function classifyPromptEvent(event: PromptEvent, _state?: unknown, opts: { unattended?: boolean; env?: Record<string, string | undefined> } = {}): PromptClassification {
  const text = String(event.prompt ?? event.userPrompt ?? event.text ?? event.message ?? "");
  const sessionId = event.sessionId ?? event.session_id ?? null;
  const unattended = opts.unattended === true || ["1", "true", "yes"].includes(String(opts.env?.AIDLC_UNATTENDED ?? process.env.AIDLC_UNATTENDED ?? "").toLowerCase());
  if (event.hostGenerated === true || event.generated === true || event.source === "host" || event.source === "system" || event.promptSubmitted === false) {
    return { kind: "host-generated", reply: "none", text, sessionId, reason: "host-generated prompt is not a human turn" };
  }
  if (event.swarmWorktree === true) {
    return { kind: "swarm-suppressed", reply: "none", text, sessionId, reason: "swarm worktree brief is not a human turn" };
  }
  if (unattended) {
    return { kind: "unattended-suppressed", reply: "none", text, sessionId, reason: "AIDLC_UNATTENDED suppresses presence minting" };
  }
  const trimmed = text.trim();
  if (trimmed === "") {
    return { kind: "ignored", reply: "none", text, sessionId, reason: "empty prompt" };
  }
  const commandLine = trimmed.startsWith("/") || /^aidlc(?:\s|$)/i.test(trimmed);
  const words = commandLine ? trimmed.replace(/^(?:\/aidlc|\/|aidlc)\s*/i, "").trim() : trimmed;
  if (commandLine && (words.length === 0 || words.startsWith("-"))) {
    return { kind: "command-only", reply: "command", text, sessionId };
  }
  if (commandLine) {
    return { kind: "typed", reply: "reply", text: words, sessionId };
  }
  return { kind: "typed", reply: "reply", text: trimmed, sessionId };
}

export interface HumanTurnRecord {
  recorded: boolean;
  messageId: string | null;
  message: StoredMessage | null;
  audit: { appended: true; event: string; timestamp: string } | null;
  classification: PromptClassification;
  reason?: string;
}

export function recordHumanTurn(projectDir: string, event: PromptEvent, opts: { unattended?: boolean; env?: Record<string, string | undefined>; intent?: string; space?: string } = {}): HumanTurnRecord {
  const state = deriveStateFromDisk(projectDir, { intent: opts.intent, space: opts.space });
  const classification = classifyPromptEvent(event, state, opts);
  if (classification.kind !== "typed" && classification.kind !== "command-only") {
    return { recorded: false, messageId: null, message: null, audit: null, classification, reason: classification.reason ?? classification.kind };
  }
  const words = classification.kind === "command-only" ? null : classification.text;
  const message = saveMessage(projectDir, {
    session: classification.sessionId,
    at: new Date().toISOString(),
    source: "prompt",
    text: classification.text,
    picker: null,
    words,
    settings: [],
    route: { scope: null, newIntent: false, skip: [], add: [], projectType: null },
  });
  const fields: Record<string, string> = {
    Origin: "person",
    Source: "typed",
    ...(classification.sessionId ? { Session: classification.sessionId } : {}),
    ...(classification.reply === "command" ? { Reply: "command" } : {}),
    "Message Id": message.id,
  };
  const audit = state.exists ? appendAuditRow(projectDir, { event: "HUMAN_TURN", fields, intent: opts.intent, space: opts.space }) : null;
  return { recorded: true, messageId: message.id, message, audit, classification };
}
