import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadGraph, loadSensors, resolveSensorsForStage } from "../../core/tools/aidlc-graph.ts";
import { resolveSensorScriptPath } from "../../core/tools/aidlc-sensor.ts";
import { isMarkerArtifact } from "../../core/tools/aidlc-artifact-vocabulary.ts";
import { getStage } from "./definitions.ts";
import { deriveStateFromDisk } from "./state.ts";
import { workspacePaths } from "./workspace.ts";

const CORE_TEMPLATES = new URL("../../core/tools/data/templates/", import.meta.url).pathname;

export interface SensorDescriptor {
  id: string;
  path: string;
  kind: string;
  fire_on?: string;
  default_severity?: string;
  description?: string;
  category?: string;
}

export function listSensors(): SensorDescriptor[] {
  const sensors = loadSensors();
  return [...sensors.values()].map((s) => ({
    id: s.id,
    path: s.path,
    kind: String(s.manifest.kind ?? "deterministic"),
    fire_on: s.manifest.fire_on ? String(s.manifest.fire_on) : undefined,
    default_severity: s.manifest.default_severity ? String(s.manifest.default_severity) : undefined,
    description: s.manifest.description ? String(s.manifest.description) : undefined,
    category: s.manifest.category ? String(s.manifest.category) : undefined,
  })).sort((a, b) => a.id.localeCompare(b.id));
}

export function resolveSensorsForStageId(stageSlug: string): string[] {
  const stage = loadGraph().find((s) => s.slug === stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${stageSlug}`);
  return resolveSensorsForStage(stage, loadSensors()).map((s) => s.id);
}

export function sensorsEnabledForIntent(projectDir: string, opts: { intent?: string; space?: string; override?: boolean } = {}): boolean {
  if (opts.override !== undefined) return opts.override;
  const env = process.env.AIDLC_DISABLE_SENSORS;
  if (env === "1" || env?.toLowerCase() === "true") return false;
  const state = deriveStateFromDisk(projectDir, opts);
  const line = state.parsed?.fields["Sensors"] ?? "";
  if (/^off\b/i.test(line.trim())) return false;
  return true;
}

export interface SensorFindingResult {
  id: string;
  pass: boolean;
  findings: number;
  message?: string;
  raw?: unknown;
  skipped?: boolean;
}

export function runStageSensors(opts: {
  projectDir: string;
  stageSlug: string;
  artifacts?: string[];
  intent?: string;
  space?: string;
  enabledOverride?: boolean;
}): { enabled: boolean; results: SensorFindingResult[]; gateBlocking: boolean } {
  const enabled = sensorsEnabledForIntent(opts.projectDir, { intent: opts.intent, space: opts.space, override: opts.enabledOverride });
  const sensorIds = resolveSensorsForStageId(opts.stageSlug);
  if (!enabled) return { enabled: false, results: sensorIds.map((id) => ({ id, pass: true, findings: 0, skipped: true })), gateBlocking: false };
  const stage = getStage(opts.stageSlug);
  const results: SensorFindingResult[] = [];
  for (const id of sensorIds) {
    if (id !== "required-sections" || !opts.artifacts || opts.artifacts.length === 0) {
      results.push({ id, pass: true, findings: 0, skipped: true });
      continue;
    }
    let script: string;
    try { script = resolveSensorScriptPath(id); } catch (error) {
      results.push({ id, pass: false, findings: 1, message: (error as Error).message });
      continue;
    }
    for (const artifact of opts.artifacts) {
      const ws = workspacePaths(opts.projectDir, { space: opts.space, intent: opts.intent });
      const templatesDir = join(ws.spaceRoot, "memory", "templates");
      const args = ["--output-path", artifact, "--stage", opts.stageSlug];
      if (existsSync(templatesDir)) args.push("--templates-dir", templatesDir);
      if (existsSync(CORE_TEMPLATES)) args.push("--framework-templates-dir", CORE_TEMPLATES);
      const eligible = ((stage?.produces as string[] | undefined) ?? []).filter((n) => !isMarkerArtifact(n)).map((n) => n);
      if (eligible.length > 0) args.push("--template-eligible", eligible.join(","));
      const r = spawnSync(process.execPath, [script, ...args], { cwd: opts.projectDir, encoding: "utf8", timeout: 60000 });
      let parsed: any = null;
      try { parsed = JSON.parse(r.stdout.trim().split("\n").pop() ?? ""); } catch { parsed = null; }
      if (r.status !== 0 || !parsed) {
        results.push({ id, pass: false, findings: 1, message: r.stderr.trim() || "sensor execution failed", raw: parsed });
      } else {
        results.push({ id, pass: Boolean(parsed.pass), findings: Number(parsed.findings_count ?? 0), message: parsed.message, raw: parsed });
      }
    }
  }
  return { enabled: true, results, gateBlocking: results.some((r) => !r.pass && !r.skipped) };
}

export function formatGateFindings(results: readonly SensorFindingResult[]): string {
  const failed = results.filter((r) => !r.pass && !r.skipped);
  if (failed.length === 0) return "";
  return failed.map((r) => `- ${r.id}: ${r.message ?? "failed"}`).join("\n");
}
