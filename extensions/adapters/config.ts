import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HARNESS_PRODUCT_NAMES, isModelHarness } from "../../core/tools/aidlc-model-policy.ts";
import { trustGuidance } from "./packaging.ts";

const ALLOWED_KEYS = new Set(["scope", "depth", "testStrategy", "test-strategy", "projectType", "project-type", "guardPolicy", "guard-policy", "review", "sensors", "learnings", "harness"]);

function settingsPath(projectDir: string, scope: "project" | "local"): string {
  return join(projectDir, scope === "local" ? "aidlc.settings.local.json" : "aidlc.settings.json");
}
function readJson(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return {}; }
}
export function getConfig(opts: { projectDir: string; key?: string; scope?: "project" | "local" }) {
  const merged = { ...readJson(settingsPath(opts.projectDir, "project")), ...readJson(settingsPath(opts.projectDir, "local")) };
  if (opts.key) return { ok: true, key: opts.key, value: merged[opts.key] ?? null };
  return { ok: true, config: merged };
}
export function setConfig(opts: { projectDir: string; key: string; value: unknown; scope?: "project" | "local" }) {
  if (!ALLOWED_KEYS.has(opts.key)) return { ok: false, error: `Unknown config key: ${opts.key}` };
  if (opts.value === undefined || opts.value === null || typeof opts.value === "object") return { ok: false, error: `Invalid value for ${opts.key}` };
  const path = settingsPath(opts.projectDir, opts.scope ?? "project");
  const obj = readJson(path);
  obj[opts.key] = opts.value;
  writeFileSync(path, JSON.stringify(obj, null, 2) + "\n");
  return { ok: true, key: opts.key, value: opts.value, scope: opts.scope ?? "project" };
}
export function listConfig(opts: { projectDir: string }) {
  return { ok: true, entries: Object.entries(getConfig(opts).config).map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key)) };
}
export function configDiagnostics(opts: { projectDir: string; harness: "pi" | "pig"; env?: Record<string, string | undefined> }) {
  const product = isModelHarness(opts.harness) ? HARNESS_PRODUCT_NAMES[opts.harness] : opts.harness;
  const config = getConfig({ projectDir: opts.projectDir }).config;
  return { ok: true, harness: opts.harness, product, config, trust: trustGuidance(), modelPolicy: { product, sessionPolicy: "session-inherit", preset: (config as any).modelPreset ?? null }, secretsIncluded: false };
}
