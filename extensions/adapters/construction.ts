import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { validateApproval, requireRecordedApproval, type ApprovalRequest } from "./approval.ts";
import { deriveStateFromDisk } from "./state.ts";
import { getStage } from "./definitions.ts";

export interface ConstructionSettings {
  iteration: "unit-major" | "stage-major";
  checkpoints: boolean;
  execution: "serial" | "swarm";
  walkingSkeleton?: "on" | "off" | "scope-dependent";
}

export function parseConstructionSettings(stateContent: string): ConstructionSettings {
  const field = (name: string): string | undefined => {
    const m = new RegExp(`\\*\\*${name}\\*\\*:\\s*([^\\n]+)`).exec(stateContent);
    return m?.[1]?.trim();
  };
  const iterationRaw = (field("Construction Iteration") ?? "unit-major").toLowerCase();
  const execRaw = (field("Construction Execution") ?? "serial").toLowerCase();
  const cpRaw = (field("Construction Checkpoints") ?? "").toLowerCase();
  return {
    iteration: iterationRaw === "stage-major" ? "stage-major" : "unit-major",
    checkpoints: /enabled|on|true/.test(cpRaw) && !/disabled|off|false/.test(cpRaw),
    execution: execRaw === "swarm" ? "swarm" : "serial",
    walkingSkeleton: classifyWalkingSkeletonStance(stateContent),
  };
}

export function classifyWalkingSkeletonStance(text: string): "on" | "off" | "scope-dependent" {
  const section = /##\s+Walking Skeleton\s*([\s\S]*?)(?=\n##\s|$)/i.exec(text)?.[1] ?? text;
  const body = section.replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!body) return "scope-dependent";
  if (/\b(always|every greenfield feature|for all work|on)\b/i.test(body) && !/\b(never|don't|do not|off)\b/i.test(body)) return "on";
  if (/\b(never|we don't|we do not|no walking skeleton|off)\b/i.test(body)) return "off";
  if (/\b(scope-dependent|depends|only for)\b/i.test(body)) return "scope-dependent";
  return "scope-dependent";
}

export function resolveWalkingSkeletonGate(directive: any, projectDir: string): { gate: true | false; stance: "on" | "off" | "scope-dependent"; resolved: boolean } {
  const state = deriveStateFromDisk(projectDir);
  let text = state.raw ?? "";
  try {
    const org = join(projectDir, "aidlc/spaces/default/memory/org.md");
    if (existsSync(org)) text += "\n" + readFileSync(org, "utf8");
  } catch { /* ignore */ }
  const stance = classifyWalkingSkeletonStance(text);
  const resolved = directive?.gate !== "unresolved" || stance !== "scope-dependent";
  return { gate: stance === "on", stance, resolved };
}

export function orderConstructionUnits(opts: { units: readonly string[]; stages: readonly string[]; iteration: "unit-major" | "stage-major" }): Array<{ unit: string; stage: string }> {
  const steps: Array<{ unit: string; stage: string }> = [];
  if (opts.iteration === "stage-major") {
    for (const stage of opts.stages) for (const unit of opts.units) steps.push({ unit, stage });
  } else {
    for (const unit of opts.units) for (const stage of opts.stages) steps.push({ unit, stage });
  }
  return steps;
}

export function createUnitApproval(opts: { projectDir: string; unit: string; stage: string; planPath: string; approval: ApprovalRequest; intent?: string; space?: string }) {
  if (!opts.unit || !opts.stage) throw new Error("Unit approval requires unit and stage");
  if (!existsSync(opts.planPath) || statSync(opts.planPath).size === 0) {
    return { ok: false, code: "missing-plan", reason: `Unit "${opts.unit}" plan is missing or empty at ${opts.planPath}` };
  }
  return validateApproval(opts.projectDir, opts.approval, { intent: opts.intent, space: opts.space });
}

export function verifyUnitApproval(opts: { projectDir: string; unit: string; stage: string; planPath: string; approval: ApprovalRequest; intent?: string; space?: string }) {
  const result = createUnitApproval(opts);
  if (!result.ok) throw new Error(`Unit "${opts.unit}" Plan Approval refused (${result.code}): ${result.reason}`);
  return result;
}

export function requireUnitPlanApproval(opts: { projectDir: string; unit: string; stage: string; planPath: string; approval: ApprovalRequest; intent?: string; space?: string }) {
  return verifyUnitApproval(opts);
}

export function checkpointPolicyEnabledForState(stateContent: string): boolean {
  return parseConstructionSettings(stateContent).checkpoints;
}

export interface ConstructionCheckpointDescriptor {
  kind: "unit" | "skeleton";
  unit: string;
  stage: string;
  gates: string[];
  requiresApproval: boolean;
}

export function resolveCheckpoint(opts: { projectDir: string; stateContent?: string; unit?: string; stage?: string; kind?: "unit" | "skeleton"; units?: readonly string[] }): ConstructionCheckpointDescriptor {
  const stateContent = opts.stateContent ?? deriveStateFromDisk(opts.projectDir).raw ?? "";
  const settings = parseConstructionSettings(stateContent);
  const unit = opts.unit ?? "unit-1";
  const stage = opts.stage ?? "code-generation";
  const kind = opts.kind ?? (settings.walkingSkeleton === "on" && (opts.units?.[0] ?? unit) === unit ? "skeleton" : "unit");
  return { kind, unit, stage, gates: kind === "skeleton" ? ["skeleton-checkpoint"] : ["unit-checkpoint"], requiresApproval: true };
}

export function verifyCheckpointArtifacts(opts: { projectDir: string; checkpoint: ConstructionCheckpointDescriptor; artifacts: readonly string[] }): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const artifact of opts.artifacts) {
    if (!existsSync(artifact) || statSync(artifact).size === 0) missing.push(artifact);
  }
  return { ok: missing.length === 0, missing };
}

export function evaluateCheckpointOutcome(opts: {
  checkpoint: ConstructionCheckpointDescriptor;
  approval?: { ok: boolean; code?: string; reason?: string };
  verification?: { ok: boolean; missing?: string[] };
}) {
  if (opts.verification && !opts.verification.ok) {
    return { ok: false, haltAndAsk: true, autoApproved: false, reason: `checkpoint verification failed: missing ${ (opts.verification.missing ?? []).join(", ") || "artifacts" }` };
  }
  if (!opts.approval || !opts.approval.ok) {
    return { ok: false, haltAndAsk: true, autoApproved: false, reason: opts.approval?.reason ?? "checkpoint requires recorded human approval" };
  }
  return { ok: true, haltAndAsk: false, autoApproved: false, reason: "approved" };
}

export function formatHaltAndAsk(checkpoint: ConstructionCheckpointDescriptor, findings: string[] | string): string {
  const detail = Array.isArray(findings) ? findings.join("; ") : findings;
  return `AI-DLC halted at ${checkpoint.kind} checkpoint for unit "${checkpoint.unit}" (stage "${checkpoint.stage}"): ${detail}. Ask the person how to proceed; do not continue automatically.`;
}

export function stageDefinitionForConstruction(stageSlug: string) {
  return getStage(stageSlug);
}
