import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveStateFromDisk, type DiskState } from "./state.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const CONTINUE_HOOK = resolve(ROOT, "core/hooks/aidlc-continue-workflow.ts");

export interface ContinuationEvent {
  type?: string;
  kind?: string;
  event?: string;
  aborted?: boolean;
  sessionId?: string;
  session_id?: string;
  stop_hook_active?: boolean;
  stopHookActive?: boolean | number;
  transcript_path?: string;
  transcriptPath?: string;
  cwd?: string;
  backgroundSubagent?: boolean;
  subagentInflight?: boolean;
  autonomyChoice?: boolean;
  conversational?: boolean;
  [key: string]: unknown;
}

export interface ContinuationOptions {
  projectDir?: string;
  env?: Record<string, string | undefined>;
  autonomous?: boolean;
  unattended?: boolean;
  interactiveCap?: number;
  autonomousCap?: number;
  stopCount?: number;
  hookRunner?: (input: string, opts: { projectDir: string; env: Record<string, string | undefined> }) => { exitCode: number; stdout: string; stderr: string };
}

export function recursionCapFor(opts: ContinuationOptions = {}): number {
  const autonomous = opts.autonomous === true || /^(1|true|yes)$/i.test(String(opts.env?.AIDLC_AUTONOMOUS ?? process.env.AIDLC_AUTONOMOUS ?? "")) ||
    opts.env?.AIDLC_UNATTENDED === "1" || process.env.AIDLC_UNATTENDED === "1";
  return autonomous ? (opts.autonomousCap ?? 8) : (opts.interactiveCap ?? 2);
}

export function carveOutReason(event: ContinuationEvent, state: DiskState | null, opts: ContinuationOptions = {}): string | null {
  const type = String(event.event ?? event.type ?? event.kind ?? "agent_settled");
  if (type === "turn_end" || type === "agent_end") return "not-settled-turn-end";
  if (type !== "agent_settled" && type !== "settled") return "not-settled-event";
  if (event.aborted === true) return "aborted";
  if (event.conversational === true) return "conversational-stop";
  if (event.backgroundSubagent === true || event.subagentInflight === true) return "background-subagent";
  if (event.autonomyChoice === true) return "autonomy-choice";
  const unattended = opts.unattended === true || ["1", "true", "yes"].includes(String(opts.env?.AIDLC_UNATTENDED ?? process.env.AIDLC_UNATTENDED ?? "").toLowerCase());
  if (unattended) return "unattended";
  const active = state?.parsed?.activeStage;
  const status = active ? state?.parsed?.stageStatus[active] : undefined;
  if (status === "awaiting-approval") return "awaiting-approval";
  if (status === "revising") return "revising";
  return null;
}

export function mapSettledToStopInput(event: ContinuationEvent, opts: ContinuationOptions = {}): string {
  const sessionId = String(event.sessionId ?? event.session_id ?? "");
  const stopActive = typeof event.stopHookActive === "number"
    ? event.stopHookActive > 0
    : event.stop_hook_active === true || event.stopHookActive === true || (opts.stopCount ?? 0) > 0;
  const payload: Record<string, unknown> = {
    hook_event_name: "Stop",
    session_id: sessionId,
    stop_hook_active: stopActive,
    cwd: event.cwd ?? opts.projectDir ?? process.cwd(),
  };
  const transcript = event.transcript_path ?? event.transcriptPath;
  if (typeof transcript === "string" && transcript) payload.transcript_path = transcript;
  return JSON.stringify(payload);
}

function defaultHookRunner(input: string, opts: { projectDir: string; env: Record<string, string | undefined> }) {
  const r = spawnSync(process.execPath, [CONTINUE_HOOK], {
    cwd: opts.projectDir,
    env: { ...process.env, ...opts.env, AIDLC_PROJECT_DIR: opts.projectDir, CLAUDE_PROJECT_DIR: opts.projectDir },
    input,
    encoding: "utf8",
    timeout: 30000,
  });
  return { exitCode: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function parseHookDecision(stdout: string): { decision?: string; reason?: string; directiveKind?: string } | null {
  const trimmed = stdout.trim();
  if (!trimmed) return null;
  const line = trimmed.split("\n").find((l) => l.trim().startsWith("{")) ?? trimmed;
  try {
    const obj = JSON.parse(line);
    if (obj && typeof obj === "object") {
      return {
        decision: typeof obj.decision === "string" ? obj.decision : undefined,
        reason: typeof obj.reason === "string" ? obj.reason : undefined,
        directiveKind: typeof obj.kind === "string" ? obj.kind : undefined,
      };
    }
  } catch {
    // diagnostic text outputs are treated as allow/fail-open per upstream contract
  }
  return null;
}

export interface ContinuationVerdict {
  continue: boolean;
  reason?: string;
  decision?: string;
  carveOut?: string | null;
  cap?: number;
  stopCount?: number;
}

export function evaluateContinuation(event: ContinuationEvent, opts: ContinuationOptions = {}): ContinuationVerdict {
  const projectDir = opts.projectDir ?? event.cwd ?? process.cwd();
  const state = deriveStateFromDisk(projectDir);
  const carve = carveOutReason(event, state, opts);
  if (carve) return { continue: false, reason: carve, carveOut: carve };
  const cap = recursionCapFor(opts);
  const count = opts.stopCount ?? (typeof event.stopHookActive === "number" ? event.stopHookActive : 0);
  if (count >= cap) return { continue: false, reason: "recursion-cap", carveOut: null, cap, stopCount: count };
  const input = mapSettledToStopInput(event, opts);
  let result: { exitCode: number; stdout: string; stderr: string };
  try {
    result = (opts.hookRunner ?? defaultHookRunner)(input, { projectDir, env: { ...(opts.env ?? {}), ...(opts.stopCount !== undefined ? { AIDLC_STOP_HOOK_ACTIVE: opts.stopCount > 0 ? "1" : "" } : {}) } });
  } catch {
    return { continue: false, reason: "diagnostic-failure", carveOut: null, cap, stopCount: count };
  }
  const decision = parseHookDecision(result.stdout);
  if (!decision) return { continue: false, reason: "no-continuation", carveOut: null, cap, stopCount: count };
  if (decision.decision === "block") {
    const reason = (decision.reason ?? result.stderr ?? "").trim();
    return { continue: true, decision: "block", reason: reason || "continue", carveOut: null, cap, stopCount: count };
  }
  return { continue: false, reason: decision.reason ?? "allow", decision: decision.decision ?? "allow", carveOut: null, cap, stopCount: count };
}

export function createSettledRunHandler(baseOpts: ContinuationOptions = {}) {
  const counts = new Map<string, number>();
  const handler = async (event: ContinuationEvent, ctx?: any) => {
    const type = String(event.event ?? event.type ?? event.kind ?? "agent_settled");
    if (type !== "agent_settled" && type !== "settled") return { continue: false, reason: "not-settled-event" };
    const projectDir = baseOpts.projectDir ?? event.cwd ?? ctx?.cwd ?? process.cwd();
    const sessionId = String(event.sessionId ?? event.session_id ?? ctx?.sessionId ?? "session");
    const count = counts.get(sessionId) ?? 0;
    const verdict = evaluateContinuation(event, {
      ...baseOpts,
      projectDir,
      stopCount: count,
      env: { ...(baseOpts.env ?? {}), ...(count > 0 ? { AIDLC_STOP_HOOK_ACTIVE: "1" } : {}) },
    });
    counts.set(sessionId, count + 1);
    return verdict;
  };
  handler.reset = (sessionId?: string) => {
    if (sessionId === undefined) counts.clear();
    else counts.delete(sessionId);
  };
  handler.counts = counts;
  return handler;
}
