import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DATA_DIR = join(ROOT, "core/tools/data");
const AGENTS_DIR = join(ROOT, "core/agents");
const KNOWLEDGE_DIR = join(ROOT, "core/knowledge");

export interface StageDefinition {
  slug: string;
  number: string;
  name: string;
  phase: string;
  lead_agent?: string;
  support_agents?: string[];
  produces?: string[];
  consumes?: string[];
  requires_stage?: string[];
  scopes?: string[];
  sensors?: string[];
  sensors_applicable?: string[];
  rules_in_context?: Array<{ path: string; scope?: string }>;
  [key: string]: unknown;
}

export interface ScopeGridEntry {
  stages: Record<string, "EXECUTE" | "SKIP">;
  [key: string]: unknown;
}

export type ScopeGrid = Record<string, ScopeGridEntry>;

const PHASE_ORDER = ["initialization", "ideation", "inception", "construction", "operation"] as const;

export function loadStageGraph(): StageDefinition[] {
  return JSON.parse(readFileSync(join(DATA_DIR, "stage-graph.json"), "utf8")) as StageDefinition[];
}

export function loadScopeGrid(): ScopeGrid {
  return JSON.parse(readFileSync(join(DATA_DIR, "scope-grid.json"), "utf8")) as ScopeGrid;
}

export function listPhases(): string[] {
  const seen = new Set(loadStageGraph().map((s) => s.phase));
  const ordered = PHASE_ORDER.filter((p) => seen.has(p));
  for (const p of seen) if (!ordered.includes(p as typeof PHASE_ORDER[number])) ordered.push(p as typeof PHASE_ORDER[number]);
  return [...ordered];
}

export function listStages(): StageDefinition[] {
  const phaseRank = new Map(PHASE_ORDER.map((p, i) => [p, i]));
  return [...loadStageGraph()].sort((a, b) =>
    (phaseRank.get(a.phase as typeof PHASE_ORDER[number]) ?? 99) - (phaseRank.get(b.phase as typeof PHASE_ORDER[number]) ?? 99) ||
    String(a.number).localeCompare(String(b.number), undefined, { numeric: true }) ||
    a.slug.localeCompare(b.slug));
}

export function listScopes(): string[] {
  return Object.keys(loadScopeGrid()).sort();
}

export function getStage(slug: string): StageDefinition | undefined {
  return loadStageGraph().find((s) => s.slug === slug);
}

export function getScope(name: string): ScopeGridEntry | undefined {
  return loadScopeGrid()[name];
}

export function listAgents(): string[] {
  return readdirSync(AGENTS_DIR)
    .filter((f) => /^aidlc-.+-agent\.md$/.test(f))
    .map((f) => f.replace(/\.md$/, ""))
    .sort();
}

export function listKnowledgeLayers(): string[] {
  return readdirSync(KNOWLEDGE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "aidlc-shared")
    .map((entry) => entry.name)
    .sort();
}

export function resolveStageDefinitionsForScope(scope: string): Array<StageDefinition & { grid: "EXECUTE" | "SKIP" }> {
  const grid = loadScopeGrid()[scope];
  if (!grid) throw new Error(`Unknown scope: ${scope}`);
  return listStages().map((stage) => ({
    ...stage,
    grid: grid.stages[stage.slug] ?? "SKIP",
  }));
}
