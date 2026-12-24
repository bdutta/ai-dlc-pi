import { deriveStateFromDisk } from "./state.ts";

export function progressSummary(projectDir: string, opts: { intent?: string; space?: string } = {}) {
  const state = deriveStateFromDisk(projectDir, opts);
  if (!state.exists || !state.parsed) {
    return { hasWorkflow: false, stage: null, phase: null, completedStages: 0, totalStages: 0, percent: 0, unit: null, text: "" };
  }
  const p = state.parsed;
  const totalStages = p.stageOrder.length;
  const completedStages = p.completedStages.length;
  const stage = p.activeStage ?? p.completedStages[p.completedStages.length - 1] ?? null;
  const phase = p.activePhase ?? (stage ? p.fields["Active Phase"] ?? null : null);
  const unitMatch = /\*\*Current Unit\*\*:\s*(.+)/.exec(state.raw ?? "") ?? /\*\*Unit\*\*:\s*(.+)/.exec(state.raw ?? "");
  const unit = unitMatch ? unitMatch[1].trim() : null;
  const percent = totalStages > 0 ? Math.round((completedStages / totalStages) * 100) : 0;
  const stageText = stage ? `${stage}${phase ? ` (${phase})` : ""}` : "no active stage";
  const text = `aidlc: ${stageText} ${completedStages}/${totalStages}${unit ? ` unit ${unit}` : ""}`;
  return { hasWorkflow: true, stage, phase, completedStages, totalStages, percent, unit, text };
}

export function formatStatusLine(summary: ReturnType<typeof progressSummary>): string {
  return summary.hasWorkflow ? summary.text : "aidlc: no active workflow";
}

export function pushStatusToHost(ctx: any, summary: ReturnType<typeof progressSummary>): boolean {
  const setStatus = ctx?.ui?.setStatus;
  if (typeof setStatus !== "function") return false;
  try {
    setStatus("aidlc", summary.hasWorkflow ? summary.text : "");
    return true;
  } catch { return false; }
}

export function statusWidgetLines(summary: ReturnType<typeof progressSummary>): string[] {
  if (!summary.hasWorkflow) return [];
  return [
    `AI-DLC Stage: ${summary.stage ?? "-"}${summary.phase ? ` (${summary.phase})` : ""}`,
    `Progress: ${summary.completedStages}/${summary.totalStages} (${summary.percent}%)`,
    ...(summary.unit ? [`Unit: ${summary.unit}`] : []),
  ].slice(0, 3);
}
