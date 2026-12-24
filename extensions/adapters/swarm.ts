import { parseBoltDag, type UnitDependencyEdge } from "../../core/tools/aidlc-unit-dag.ts";
import { appendAuditRow } from "./state.ts";
import { resolveDepthBudget } from "./dispatcher.ts";

export interface SwarmBatchResult {
  batch: number;
  units: string[];
  status: "completed" | "failed" | "halted" | "rejected";
  results: any[];
  failedUnit?: string;
  halted?: { atBatch: number; failedUnit: string; message: string; options: string[] };
  serialFallback?: boolean;
}

export function parseUnitDagFromDocument(content: string): { ok: true; units: UnitDependencyEdge[]; batches: string[][]; edges: UnitDependencyEdge[] } | { ok: false; reason: string; detail: string } {
  const parsed = parseBoltDag(content);
  if (!parsed.ok) return { ok: false, reason: parsed.reason, detail: parsed.detail };
  return { ok: true, units: parsed.units, batches: parsed.batches, edges: parsed.units };
}

export function computeReadyBatches(opts: { units?: readonly string[]; edges?: readonly UnitDependencyEdge[]; completed?: readonly string[] }): string[][] {
  if (opts.edges) {
    const deps = new Map(opts.edges.map((e) => [e.name, e.depends_on]));
    const remaining = new Set(opts.edges.map((e) => e.name));
    for (const done of opts.completed ?? []) remaining.delete(done);
    const batches: string[][] = [];
    while (remaining.size > 0) {
      const level: string[] = [];
      for (const name of remaining) {
        const reqs = deps.get(name) ?? [];
        if (reqs.every((dep) => !remaining.has(dep))) level.push(name);
      }
      if (level.length === 0) throw new Error("Unit dependency cycle detected");
      level.sort();
      for (const u of level) remaining.delete(u);
      batches.push(level);
    }
    return batches;
  }
  const units = [...(opts.units ?? [])];
  const done = new Set(opts.completed ?? []);
  return units.length === 0 ? [] : [units.filter((u) => !done.has(u)).sort()];
}

export function resolveSwarmBatchCheckpoint(opts: { projectDir: string; batch: number; units: readonly string[]; session?: string; approved?: boolean; rejected?: boolean; errors?: readonly string[] }) {
  const ready = (opts.errors ?? []).length === 0;
  if (opts.rejected) return { batch: opts.batch, units: [...opts.units], ready, approved: false, rejected: true, human_required: true, errors: [...(opts.errors ?? [])], action: "rejected" as const };
  if (opts.approved) return { batch: opts.batch, units: [...opts.units], ready, approved: true, rejected: false, human_required: false, errors: [...(opts.errors ?? [])], action: "approved" as const };
  return { batch: opts.batch, units: [...opts.units], ready, approved: false, rejected: false, human_required: true, errors: [...(opts.errors ?? [])], action: "ask" as const };
}

export function approveSwarmBatchCheckpoint(projectDir: string, opts: { batch: number; units: readonly string[]; session?: string }) {
  appendAuditRow(projectDir, { event: "SWARM_STARTED", fields: { Batch: String(opts.batch), Units: opts.units.join(","), Decision: "approved", ...(opts.session ? { Session: opts.session } : {}) } });
  return resolveSwarmBatchCheckpoint({ projectDir, batch: opts.batch, units: opts.units, approved: true });
}

export function rejectSwarmBatchCheckpoint(projectDir: string, opts: { batch: number; units: readonly string[]; session?: string }) {
  appendAuditRow(projectDir, { event: "SWARM_UNIT_FAILED", fields: { Batch: String(opts.batch), Units: opts.units.join(","), Reason: "batch-rejected", ...(opts.session ? { Session: opts.session } : {}) } });
  return resolveSwarmBatchCheckpoint({ projectDir, batch: opts.batch, units: opts.units, rejected: true });
}

export async function runSwarmBatches(opts: {
  projectDir: string;
  sessionId: string;
  unitsDoc?: string;
  edges?: readonly UnitDependencyEdge[];
  units?: readonly string[];
  dispatcher: { dispatchOne: (req: any) => Promise<any> };
  stage?: string;
  agent?: string;
  maxParallel?: number;
  parentDepth?: number;
  depthBudget?: { maxDepth?: number };
  checkpointPolicy?: boolean;
  checkpointDecisions?: Array<"approved" | "rejected" | "ask">;
  maxUnitAttempts?: number;
  fallbackToSerial?: boolean;
  completed?: readonly string[];
}) {
  if (opts.depthBudget) resolveDepthBudget({ parentDepth: opts.parentDepth ?? 0, maxDepth: opts.depthBudget.maxDepth });
  let batches: string[][];
  if (opts.unitsDoc) {
    const parsed = parseUnitDagFromDocument(opts.unitsDoc);
    if (!parsed.ok) return { ok: false, error: `${parsed.reason}: ${parsed.detail}`, batches: [] as SwarmBatchResult[] };
    batches = parsed.batches;
  } else {
    batches = computeReadyBatches({ edges: opts.edges, units: opts.units, completed: opts.completed });
  }
  const stage = opts.stage ?? "code-generation";
  const agent = opts.agent ?? "aidlc-developer-agent";
  const maxParallel = Math.max(1, Math.min(opts.maxParallel ?? 2, 4));
  const results: SwarmBatchResult[] = [];
  for (let i = 0; i < batches.length; i++) {
    const batchNo = i + 1;
    const units = batches[i];
    if (opts.checkpointPolicy) {
      const decision = opts.checkpointDecisions?.[i] ?? "approved";
      if (decision === "rejected") {
        const ck = rejectSwarmBatchCheckpoint(opts.projectDir, { batch: batchNo, units, session: opts.sessionId });
        results.push({ batch: batchNo, units, status: "rejected", results: [], halted: { atBatch: batchNo, failedUnit: units[0] ?? "", message: "batch checkpoint rejected", options: ["revise", "abort"] } });
        return { ok: false, halted: true, batches: results };
      }
      if (decision === "ask") {
        resolveSwarmBatchCheckpoint({ projectDir: opts.projectDir, batch: batchNo, units, session: opts.sessionId });
        return { ok: false, waiting: true, ask: { batch: batchNo, units }, batches: results };
      }
      approveSwarmBatchCheckpoint(opts.projectDir, { batch: batchNo, units, session: opts.sessionId });
    } else {
      appendAuditRow(opts.projectDir, { event: "SWARM_STARTED", fields: { Batch: String(batchNo), Units: units.join(","), Session: opts.sessionId } });
    }
    const batchResults: any[] = [];
    let failedUnit: string | null = null;
    const runOne = async (unit: string) => {
      appendAuditRow(opts.projectDir, { event: "SUBAGENT_DISPATCHED", fields: { Stage: stage, Agent: agent, Mode: "swarm", Unit: unit, Batch: String(batchNo), Receipt: `${opts.sessionId}-b${batchNo}-${unit}` } });
      const r = await opts.dispatcher.dispatchOne({ stage, agent, mode: "swarm", unit, directive: { mode: "swarm", unit }, parentDepth: opts.parentDepth, unitGroup: units });
      const status = r?.status ?? (r?.error ? "failed" : "completed");
      if (status === "failed") {
        appendAuditRow(opts.projectDir, { event: "SWARM_UNIT_FAILED", fields: { Stage: stage, Agent: agent, Unit: unit, Batch: String(batchNo), Error: String(r?.error ?? "unit failed").slice(0, 200) } });
        failedUnit = unit;
      } else {
        appendAuditRow(opts.projectDir, { event: "SUBAGENT_COMPLETED", fields: { Stage: stage, Agent: agent, Unit: unit, Batch: String(batchNo), Outcome: "completed" } });
      }
      return { unit, ...r };
    };
    const dispatchSequentially = async () => {
      for (const u of units) batchResults.push(await runOne(u));
    };
    const useSerial = maxParallel === 1 || opts.fallbackToSerial === true && opts.depthBudget?.maxDepth === 0;
    if (useSerial) {
      await dispatchSequentially();
    } else {
      for (let start = 0; start < units.length; start += maxParallel) {
        const chunk = units.slice(start, start + maxParallel);
        const chunkRes = await Promise.all(chunk.map(runOne));
        batchResults.push(...chunkRes);
      }
    }
    if (failedUnit) {
      const halted = { atBatch: batchNo, failedUnit, message: `AI-DLC swarm halted: unit "${failedUnit}" failed in batch ${batchNo}. Ask the person how to proceed; dependents not dispatched.`, options: ["retry", "skip", "abort"] };
      results.push({ batch: batchNo, units, status: "halted", results: batchResults, failedUnit, halted });
      return { ok: false, halted: true, batches: results };
    }
    results.push({ batch: batchNo, units, status: "completed", results: batchResults });
  }
  return { ok: true, batches: results, serialFallback: opts.fallbackToSerial === true && maxParallel === 1 };
}
