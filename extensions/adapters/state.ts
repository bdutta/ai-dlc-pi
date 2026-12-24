import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { appendAuditEntryUnlocked } from "../../core/tools/aidlc-audit.ts";
import { withAuditLock, writeFileAtomic } from "../../core/tools/aidlc-locks.ts";
import { getStage } from "./definitions.ts";
import { workspacePaths } from "./workspace.ts";

export type StageCheckbox = "pending" | "in-progress" | "awaiting-approval" | "revising" | "completed" | "skipped";

const CHECKBOX_STATUS: Record<string, StageCheckbox> = {
  " ": "pending",
  "-": "in-progress",
  "?": "awaiting-approval",
  R: "revising",
  x: "completed",
  S: "skipped",
};

export interface ParsedState {
  fields: Record<string, string>;
  project: string | undefined;
  projectType: string | undefined;
  scope: string | undefined;
  revisionCount: number | null;
  stageStatus: Record<string, StageCheckbox>;
  stageOrder: string[];
  activeStage: string | null;
  activePhase: string | null;
  completedStages: string[];
}

export function parseState(content: string): ParsedState {
  const fields: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const m = /^\s*-\s+\*\*([^*]+)\*\*:\s*(.*)$/.exec(line);
    if (m && !(m[1].trim() in fields)) fields[m[1].trim()] = m[2].trim();
  }
  const stageStatus: Record<string, StageCheckbox> = {};
  const stageOrder: string[] = [];
  let inStageProgress = false;
  for (const line of content.split(/\r?\n/)) {
    if (/^##\s+Stage Progress\b/.test(line)) { inStageProgress = true; continue; }
    if (inStageProgress && /^##\s+/.test(line)) { inStageProgress = false; continue; }
    if (!inStageProgress) continue;
    const m = /^\s*-\s+\[([ x?\-RS])\]\s+([a-z0-9-]+)\b/.exec(line);
    if (!m) continue;
    stageStatus[m[2]] = CHECKBOX_STATUS[m[1]] ?? "pending";
    stageOrder.push(m[2]);
  }
  const activeStage = stageOrder.find((slug) => stageStatus[slug] === "in-progress" || stageStatus[slug] === "awaiting-approval" || stageStatus[slug] === "revising") ?? null;
  const activePhase = activeStage ? getStage(activeStage)?.phase ?? null : null;
  const completedStages = stageOrder.filter((slug) => stageStatus[slug] === "completed");
  const revisionRaw = fields["Revision Count"];
  return {
    fields,
    project: fields["Project"],
    projectType: fields["Project Type"],
    scope: fields["Scope"],
    revisionCount: revisionRaw !== undefined && /^\d+$/.test(revisionRaw) ? Number(revisionRaw) : null,
    stageStatus,
    stageOrder,
    activeStage,
    activePhase,
    completedStages,
  };
}

export interface DiskState {
  exists: boolean;
  recordRoot: string | null;
  statePath: string | null;
  parsed: ParsedState | null;
  raw: string | null;
}

export function deriveStateFromDisk(projectDir: string, opts: { space?: string; intent?: string } = {}): DiskState {
  const paths = workspacePaths(projectDir, opts);
  if (!paths.intentRoot || !paths.stateFile) return { exists: false, recordRoot: paths.intentRoot, statePath: paths.stateFile, parsed: null, raw: null };
  if (!existsSync(paths.stateFile)) return { exists: false, recordRoot: paths.intentRoot, statePath: paths.stateFile, parsed: null, raw: null };
  const raw = readFileSync(paths.stateFile, "utf8");
  return { exists: true, recordRoot: paths.intentRoot, statePath: paths.stateFile, parsed: parseState(raw), raw };
}

export interface AuditRow {
  file: string;
  index: number;
  event: string | null;
  block: string;
}

export function readAuditShards(projectDir: string, opts: { space?: string; intent?: string } = {}): AuditRow[] {
  const paths = workspacePaths(projectDir, opts);
  if (!paths.auditDir || !existsSync(paths.auditDir)) return [];
  const rows: AuditRow[] = [];
  for (const file of readdirSync(paths.auditDir).filter((f) => f.endsWith(".md")).sort()) {
    const content = readFileSync(join(paths.auditDir, file), "utf8");
    const blocks = content.split(/\n(?=##\s)/).filter((b) => b.includes("**Event**:"));
    blocks.forEach((block, index) => {
      const event = /\*\*Event\*\*:\s*([^\n]+)/.exec(block)?.[1]?.trim() ?? null;
      rows.push({ file, index, event, block });
    });
  }
  return rows;
}

export function appendAuditRow(
  projectDir: string,
  opts: { event: string; fields?: Record<string, string>; intent?: string; space?: string },
): { appended: true; event: string; timestamp: string } {
  return withAuditLock(projectDir, () =>
    appendAuditEntryUnlocked(opts.event, opts.fields ?? {}, projectDir, opts.intent, opts.space),
  opts.intent, opts.space);
}

export function mutateStateAuditFirst(
  projectDir: string,
  opts: {
    event: string;
    fields?: Record<string, string>;
    intent?: string;
    space?: string;
    mutate: (current: string | null, audit: { timestamp: string }) => string | null | void;
  },
): { audit: { appended: true; event: string; timestamp: string }; state: string | null; mutated: boolean } {
  const paths = workspacePaths(projectDir, { space: opts.space, intent: opts.intent });
  if (!paths.stateFile) throw new Error("No active intent record selected");
  return withAuditLock(projectDir, () => {
    const audit = appendAuditEntryUnlocked(opts.event, opts.fields ?? {}, projectDir, opts.intent, opts.space);
    const current = existsSync(paths.stateFile) ? readFileSync(paths.stateFile, "utf8") : null;
    const next = opts.mutate(current, { timestamp: audit.timestamp });
    let state = current;
    if (typeof next === "string" && next !== current) {
      writeFileAtomic(paths.stateFile!, next);
      state = next;
    }
    return { audit, state, mutated: typeof next === "string" && next !== current };
  }, opts.intent, opts.space);
}
