import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadGraph, loadRules, resolveRulesForStage as coreResolveRulesForStage } from "../../core/tools/aidlc-graph.ts";
import { writeFileAtomic } from "../../core/tools/aidlc-locks.ts";
import { listAgents } from "./definitions.ts";
import { workspacePaths } from "./workspace.ts";

const CORE_MEMORY = new URL("../../core/memory/", import.meta.url);
const CORE_KNOWLEDGE = new URL("../../core/knowledge/", import.meta.url);

export interface RulePart {
  path: string;
  scope: string;
  content: string;
}

function memoryDirFor(projectDir: string | undefined, space?: string): string | null {
  if (projectDir) {
    const ws = workspacePaths(projectDir, { space });
    const candidate = join(ws.spaceRoot, "memory");
    if (existsSync(candidate)) return candidate;
  }
  const core = CORE_MEMORY.pathname;
  return existsSync(core) ? core : null;
}

export function resolveRulesForStage(stageSlug: string, opts: { projectDir?: string; space?: string; memoryDir?: string } = {}): Array<{ path: string; scope: string; content?: string }> {
  const stage = loadGraph().find((s) => s.slug === stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${stageSlug}`);
  const dir = opts.memoryDir ?? memoryDirFor(opts.projectDir, opts.space);
  const prev = process.env.AIDLC_RULES_DIR;
  try {
    if (dir) process.env.AIDLC_RULES_DIR = dir;
    const rules = loadRules();
    const resolved = coreResolveRulesForStage(stage, rules);
    return resolved.map((r) => {
      const rel = r.path.split("/memory/").pop() ?? r.path;
      let content = "";
      if (dir) {
        const file = join(dir, rel);
        if (existsSync(file)) content = readFileSync(file, "utf8");
      }
      return { ...r, content };
    });
  } finally {
    if (prev === undefined) delete process.env.AIDLC_RULES_DIR;
    else process.env.AIDLC_RULES_DIR = prev;
  }
}

export function listKnowledgeLayers(): string[] {
  return readdirSync(CORE_KNOWLEDGE.pathname, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "aidlc-shared")
    .map((entry) => entry.name)
    .sort();
}

export function resolveKnowledgeForAgent(agentSlug: string): { agent: string; dir: string; files: string[]; shared: string[] } {
  const normalized = agentSlug.startsWith("aidlc-") ? agentSlug : `aidlc-${agentSlug}${agentSlug.endsWith("-agent") ? "" : "-agent"}`;
  const dir = join(CORE_KNOWLEDGE.pathname, normalized);
  if (!existsSync(dir)) throw new Error(`Unknown agent knowledge layer: ${agentSlug}`);
  const files = readdirSync(dir).sort();
  const sharedDir = join(CORE_KNOWLEDGE.pathname, "aidlc-shared");
  const shared = existsSync(sharedDir) ? readdirSync(sharedDir).sort() : [];
  return { agent: normalized, dir, files, shared };
}

export interface StageRuleContext {
  stage: string;
  parts: RulePart[];
  text: string;
  sources: string[];
  knowledgeLayers: Array<{ agent: string; dir: string; files: string[] }>;
  delegated: boolean;
}

export function buildStageRuleContext(opts: {
  projectDir: string;
  stageSlug: string;
  agentSlug?: string;
  space?: string;
  isDelegated?: boolean;
}): StageRuleContext {
  const stage = loadGraph().find((s) => s.slug === opts.stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${opts.stageSlug}`);
  const parts = resolveRulesForStage(opts.stageSlug, { projectDir: opts.projectDir, space: opts.space }) as RulePart[];
  const agents = new Set<string>();
  const requested = opts.agentSlug ?? stage.lead_agent;
  if (requested) agents.add(String(requested));
  for (const a of stage.support_agents ?? []) agents.add(String(a));
  const layers = [...agents].map((agent) => {
    const info = resolveKnowledgeForAgent(agent);
    return { agent: info.agent, dir: info.dir, files: info.files };
  });
  return {
    stage: opts.stageSlug,
    parts,
    text: parts.map((p) => p.content).filter(Boolean).join("\n\n"),
    sources: parts.map((p) => p.path),
    knowledgeLayers: layers,
    delegated: Boolean(opts.isDelegated),
  };
}

function deliveryFile(projectDir: string, sessionId: string): string {
  const safe = String(sessionId).replace(/[^A-Za-z0-9._-]/g, "_") || "session";
  return join(workspacePaths(projectDir).engineDir, "rules-held", `${safe}.json`);
}

export function recordRulesDelivered(projectDir: string, opts: { sessionId: string; stageSlug: string; digest?: string }): void {
  const file = deliveryFile(projectDir, opts.sessionId);
  mkdirSync(join(file, ".."), { recursive: true });
  let data: { sessions?: Record<string, unknown>; stages?: Record<string, string> } = {};
  if (existsSync(file)) {
    try { data = JSON.parse(readFileSync(file, "utf8")); } catch { data = {}; }
  }
  const stages = { ...(data.stages ?? {}), [opts.stageSlug]: opts.digest ?? "delivered" };
  writeFileAtomic(file, JSON.stringify({ v: 1, stages }, null, 2) + "\n");
}

export function rulesHeldForSession(projectDir: string, sessionId: string, stageSlug?: string): boolean {
  const file = deliveryFile(projectDir, sessionId);
  if (!existsSync(file)) return false;
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (!data?.stages) return false;
    return stageSlug ? Boolean(data.stages[stageSlug]) : Object.keys(data.stages).length > 0;
  } catch {
    return false;
  }
}

export function clearRulesDelivery(projectDir: string, sessionId: string): void {
  const file = deliveryFile(projectDir, sessionId);
  try { writeFileAtomic(file, JSON.stringify({ v: 1, stages: {} }) + "\n"); } catch { /* ignore */ }
}
