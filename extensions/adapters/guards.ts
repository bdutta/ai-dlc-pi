import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateReviewerScope, type ReviewerDispatch } from "../../core/hooks/aidlc-reviewer-scope.ts";
import { artifactFilename } from "../../core/tools/aidlc-artifact-vocabulary.ts";
import { getStage } from "./definitions.ts";
import { deriveStateFromDisk, readAuditShards } from "./state.ts";
import { workspacePaths } from "./workspace.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");

export type GuardId = "state-transition" | "plan-approval" | "reviewer-scope" | "review-freeze";

export interface GuardMember {
  id: GuardId;
  hookFile: string;
  canHardBlock: (manifest?: { name?: string }) => boolean;
}

export interface GuardResult {
  guard: GuardId;
  evaluated: boolean;
  block: boolean;
  reason?: string;
}

export interface ToolCallGuardOptions {
  projectDir?: string;
  reviewerDispatch?: ReviewerDispatch;
  env?: Record<string, string | undefined>;
  evaluators?: Partial<Record<GuardId, (event: any, opts: ToolCallGuardOptions) => GuardResult>>;
}

export const GUARD_MEMBERS: GuardMember[] = [
  { id: "state-transition", hookFile: "core/hooks/aidlc-state-transition-guard.ts", canHardBlock: () => true },
  { id: "plan-approval", hookFile: "core/hooks/aidlc-plan-approval-guard.ts", canHardBlock: () => true },
  { id: "reviewer-scope", hookFile: "core/hooks/aidlc-reviewer-scope.ts", canHardBlock: () => true },
  { id: "review-freeze", hookFile: "core/hooks/aidlc-review-freeze.ts", canHardBlock: () => true },
];

export function toUpstreamHookInput(event: any, opts: { cwd?: string } = {}): Record<string, unknown> {
  const toolName = event?.toolName ?? event?.tool_name ?? event?.name ?? "";
  const toolInput = event?.toolInput ?? event?.tool_input ?? event?.input ?? event?.arguments ?? {};
  const sessionId = event?.sessionId ?? event?.session_id ?? event?.session ?? "";
  const toolUseId = event?.toolUseId ?? event?.tool_use_id ?? event?.id ?? "";
  const agentType = event?.agentType ?? event?.agent_type ?? "";
  return {
    hook_event_name: "PreToolUse",
    tool_name: String(toolName),
    tool_input: toolInput ?? {},
    cwd: event?.cwd ?? opts.cwd ?? process.cwd(),
    session_id: String(sessionId ?? ""),
    ...(toolUseId ? { tool_use_id: String(toolUseId) } : {}),
    ...(agentType ? { agent_type: String(agentType) } : {}),
  };
}

function runHookGuard(member: GuardMember, input: Record<string, unknown>, opts: ToolCallGuardOptions): GuardResult {
  const projectDir = opts.projectDir ?? String(input.cwd ?? process.cwd());
  const script = join(ROOT, member.hookFile);
  const r = spawnSync(process.execPath, [script], {
    cwd: projectDir,
    env: { ...process.env, ...(opts.env ?? {}), AIDLC_PROJECT_DIR: projectDir, CLAUDE_PROJECT_DIR: projectDir },
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 30000,
  });
  const blocked = r.status === 2;
  const reason = blocked ? (r.stderr ?? "").trim() : undefined;
  return { guard: member.id, evaluated: true, block: blocked, ...(reason ? { reason } : {}) };
}

function isWriteOrEdit(toolName: string): boolean {
  return /^(write|edit|multiedit|apply_patch|str_replace|create|fs_write)$/i.test(toolName) || toolName === "Bash";
}

function evaluatePlanApproval(event: any, input: Record<string, unknown>, opts: ToolCallGuardOptions): GuardResult {
  const projectDir = opts.projectDir ?? String(input.cwd ?? process.cwd());
  const state = deriveStateFromDisk(projectDir);
  const toolName = String(input.tool_name ?? "");
  if (!state.exists || !state.parsed) return { guard: "plan-approval", evaluated: true, block: false };
  if (state.parsed.fields["Guards Off"]?.includes("plan-approval")) return { guard: "plan-approval", evaluated: true, block: false };
  const active = state.parsed.activeStage;
  if (active !== "code-generation") return { guard: "plan-approval", evaluated: true, block: false };
  if (!isWriteOrEdit(toolName)) return { guard: "plan-approval", evaluated: true, block: false };
  const rows = readAuditShards(projectDir);
  const approved = rows.some((r) => r.event === "PLAN_APPROVAL_RECORDED" || r.event === "PLAN_APPROVAL_SKIPPED");
  if (approved) return { guard: "plan-approval", evaluated: true, block: false };
  return {
    guard: "plan-approval",
    evaluated: true,
    block: true,
    reason: "plan-approval: code-generation plan is not recorded as approved for this work; finish the plan and get human approval before writing code.",
  };
}

function writeTargetOf(input: Record<string, unknown>): string[] {
  const toolInput = (input.tool_input ?? {}) as Record<string, unknown>;
  const paths: string[] = [];
  for (const key of ["file_path", "path", "target", "filename"]) {
    if (typeof toolInput[key] === "string") paths.push(toolInput[key] as string);
  }
  if (typeof toolInput.command === "string") {
    for (const m of (toolInput.command as string).matchAll(/(?:>|tee\s+)\s*([^\s;&|]+)/g)) paths.push(m[1]);
  }
  return paths;
}

function evaluateReviewFreeze(event: any, input: Record<string, unknown>, opts: ToolCallGuardOptions): GuardResult {
  const projectDir = opts.projectDir ?? String(input.cwd ?? process.cwd());
  const state = deriveStateFromDisk(projectDir);
  if (!state.exists || !state.parsed?.activeStage) return { guard: "review-freeze", evaluated: true, block: false };
  const stage = state.parsed.activeStage;
  const rows = readAuditShards(projectDir);
  const reviewIndex = rows.findIndex((r) => r.event === "REVIEW_COMPLETED" && /\*\*Verdict\*\*:\s*READY/.test(r.block));
  if (reviewIndex < 0) return { guard: "review-freeze", evaluated: true, block: false };
  const laterReject = rows.slice(reviewIndex + 1).some((r) => r.event === "GATE_REJECTED" || r.event === "STAGE_REVISING");
  if (laterReject) return { guard: "review-freeze", evaluated: true, block: false };
  const iface = (event?.interface ?? input.tool_input ?? {}) as Record<string, unknown>;
  const targets = [
    ...writeTargetOf(input),
    ...(typeof iface.file_path === "string" ? [iface.file_path] : []),
    ...(typeof iface.path === "string" ? [iface.path] : []),
  ];
  if (targets.length === 0) return { guard: "review-freeze", evaluated: true, block: false };
  const stageDef = getStage(stage);
  const produced = new Set(((stageDef?.produces as string[] | undefined) ?? []).map((n) => artifactFilename(n)));
  const paths = workspacePaths(projectDir);
  for (const target of targets) {
    const base = target.replace(/\\/g, "/").split("/").pop() ?? "";
    if (produced.has(base)) {
      return {
        guard: "review-freeze",
        evaluated: true,
        block: true,
        reason: `review-freeze: "${target}" is this stage's output document for stage "${stage}", and its latest review is final. Record Request Changes before editing.`,
      };
    }
    if (paths.recordRoot && resolve(target).startsWith(resolve(paths.recordRoot)) && produced.has(base)) {
      return { guard: "review-freeze", evaluated: true, block: true, reason: `review-freeze: "${target}" is frozen after final review.` };
    }
  }
  return { guard: "review-freeze", evaluated: true, block: false };
}

function evaluateReviewerScopeGuard(event: any, input: Record<string, unknown>, opts: ToolCallGuardOptions): GuardResult {
  const dispatch = opts.reviewerDispatch ?? event?.reviewerDispatch;
  if (!dispatch) return { guard: "reviewer-scope", evaluated: true, block: false };
  const verdict = evaluateReviewerScope(String(input.tool_name ?? ""), (input.tool_input ?? {}) as Record<string, unknown>, dispatch);
  if (!verdict.block) return { guard: "reviewer-scope", evaluated: true, block: false };
  return {
    guard: "reviewer-scope",
    evaluated: true,
    block: true,
    reason: `reviewer-scope: ${verdict.reason ?? `target "${verdict.target}" is outside reviewer unit "${dispatch.unit}" scope`}`,
  };
}

export function evaluateToolCallGuard(event: any, opts: ToolCallGuardOptions = {}): { block: boolean; reason: string; refusals: GuardResult[]; evaluated: GuardResult[] } {
  const cwd = opts.projectDir ?? event?.cwd ?? process.cwd();
  const input = toUpstreamHookInput(event, { cwd });
  const evaluated: GuardResult[] = [];
  for (const member of GUARD_MEMBERS) {
    if (!member.canHardBlock()) continue;
    let result: GuardResult;
    if (opts.evaluators?.[member.id]) {
      result = opts.evaluators[member.id]!(event, opts);
    } else if (member.id === "state-transition") {
      result = runHookGuard(member, input, opts);
    } else if (member.id === "plan-approval") {
      result = evaluatePlanApproval(event, input, opts);
    } else if (member.id === "review-freeze") {
      result = evaluateReviewFreeze(event, input, opts);
    } else if (member.id === "reviewer-scope") {
      result = evaluateReviewerScopeGuard(event, input, opts);
    } else {
      result = runHookGuard(member, input, opts);
    }
    evaluated.push(result);
  }
  const refusals = evaluated.filter((r) => r.block);
  return {
    block: refusals.length > 0,
    reason: refusals.map((r) => r.reason ?? `${r.guard} refused`).join("\n"),
    refusals,
    evaluated,
  };
}

export function createToolCallGuardHandler(opts: ToolCallGuardOptions = {}) {
  return async (event: any, ctx?: any) => {
    const effective = { ...opts, projectDir: opts.projectDir ?? event?.cwd ?? ctx?.cwd ?? process.cwd() };
    const verdict = evaluateToolCallGuard(event, effective);
    if (!verdict.block) return { block: false, evaluated: verdict.evaluated };
    return { block: true, decision: "block", reason: verdict.reason, refusals: verdict.refusals, evaluated: verdict.evaluated };
  };
}
