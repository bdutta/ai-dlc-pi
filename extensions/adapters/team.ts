import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claimBranchRef, claimRecordRef, planRecordRef } from "../../core/tools/aidlc-unit-holders.ts";
import { homeLocation, claimsOnBranches, unitDependencies, unitLikelyReposFrom } from "../../core/tools/aidlc-unit-teams.ts";
import { parseBoltDag } from "../../core/tools/aidlc-unit-dag.ts";

export function claimRefs(id8: string, unit: string) { return { branch: claimBranchRef(id8, unit), record: claimRecordRef(id8, unit) }; }
export function planRefs(id8: string) { return { record: planRecordRef(id8) }; }
export function resolveHomeLocation(stateContent: string) { return homeLocation(stateContent); }
export function claimsOnBranchesFor(stateContent: string) { return claimsOnBranches(stateContent); }
export function unitLikelyReposFor(doc: string) { return [...unitLikelyReposFrom(doc).entries()]; }
export function unitDependenciesFrom(doc: string) {
  const parsed = parseBoltDag(doc);
  if (parsed.ok) return parsed.units.map((u) => [u.name, u.depends_on] as const);
  return [...unitDependencies("").entries()];
}
function claimsDir(projectDir: string) { return join(projectDir, "aidlc/.aidlc-engine/claims"); }
export function createClaimReceipt(opts: { projectDir: string; intentId8: string; unit: string; owner: string; branch?: string }) {
  const dir = claimsDir(opts.projectDir); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${opts.intentId8}-${opts.unit}.json`);
  if (existsSync(file)) {
    const existing = JSON.parse(readFileSync(file, "utf8"));
    if (existing.owner !== opts.owner && !existing.released) return { ok: false, error: `unit ${opts.unit} already claimed by ${existing.owner}` };
  }
  const receipt = { ...opts, refs: claimRefs(opts.intentId8, opts.unit), released: false, at: new Date().toISOString() };
  writeFileSync(file, JSON.stringify(receipt, null, 2) + "\n");
  return { ok: true, receipt, file };
}
export function releaseClaim(opts: { projectDir: string; intentId8: string; unit: string; owner: string; reason?: string }) {
  const file = join(claimsDir(opts.projectDir), `${opts.intentId8}-${opts.unit}.json`);
  if (!existsSync(file)) return { ok: false, error: "claim not found" };
  const existing = JSON.parse(readFileSync(file, "utf8"));
  if (existing.owner !== opts.owner) return { ok: false, error: "claim owner mismatch" };
  existing.released = true; existing.releaseReason = opts.reason ?? "released";
  writeFileSync(file, JSON.stringify(existing, null, 2) + "\n");
  return { ok: true, receipt: existing };
}
export function listClaims(projectDir: string) {
  const dir = claimsDir(projectDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}
export function homeClaimGuidance(projectDir: string, stateContent: string) {
  const home = homeLocation(stateContent) ?? join(projectDir, "aidlc");
  return { home, onBranches: claimsOnBranches(stateContent), guidance: `Home claims live at ${home}; claims on branches use refs/heads/aidlc/claims/.` };
}
export function multiRepoPipelinePlan(opts: { records: Array<{ link: string; repo?: string; command?: string }>; repos: string[] }) {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const r of opts.records) {
    if (!r.link) errors.push("pipeline link missing name");
    if (seen.has(r.link)) errors.push(`duplicate pipeline link: ${r.link}`);
    seen.add(r.link);
    if (r.repo && !opts.repos.includes(r.repo)) errors.push(`unknown repo: ${r.repo}`);
  }
  if (errors.length) return { ok: false, errors, plan: [] };
  return { ok: true, errors: [], plan: opts.records.map((r, i) => ({ order: i + 1, ...r })) };
}
