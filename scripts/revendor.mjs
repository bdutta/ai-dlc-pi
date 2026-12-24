#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(join(fileURLToPath(import.meta.url), "../.."));
const args = process.argv.slice(2);
function flag(name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
function walk(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; }
export function checkRepo(root = ROOT) {
  const errors = [];
  const upstreamPath = join(root, "UPSTREAM.md");
  if (!existsSync(upstreamPath)) errors.push("UPSTREAM.md missing");
  const upstream = existsSync(upstreamPath) ? readFileSync(upstreamPath, "utf8") : "";
  if (!/3ddf616bceee11076d34d7617dadbbd5a9741282/.test(upstream)) errors.push("UPSTREAM.md missing pinned commit");
  if (!/2\.12\.0/.test(upstream)) errors.push("UPSTREAM.md missing version 2.12.0");
  if (!/MIT No Attribution|MIT-0/.test(upstream)) errors.push("UPSTREAM.md missing license");
  const manifestPath = join(root, "core-compat-manifest.json");
  if (!existsSync(manifestPath)) errors.push("core-compat-manifest.json missing");
  else {
    const m = JSON.parse(readFileSync(manifestPath, "utf8"));
    if (m.upstream?.commit !== "3ddf616bceee11076d34d7617dadbbd5a9741282") errors.push("manifest commit mismatch");
    if (m.upstream?.version !== "2.12.0") errors.push("manifest version mismatch");
    if (!Array.isArray(m.patches) || m.patches.length === 0) errors.push("manifest patches missing");
  }
  for (const doc of ["docs/DIVERGENCE-LOG.md", "docs/REVENDOR.md"]) if (!existsSync(join(root, doc))) errors.push(`${doc} missing`);
  const divergence = existsSync(join(root, "docs/DIVERGENCE-LOG.md")) ? readFileSync(join(root, "docs/DIVERGENCE-LOG.md"), "utf8") : "";
  for (let i = 1; i <= 11; i++) if (!divergence.includes(`| D-${String(i).padStart(2, "0")} |`)) errors.push(`divergence log missing D-${String(i).padStart(2, "0")}`);
  const rev = existsSync(join(root, "docs/REVENDOR.md")) ? readFileSync(join(root, "docs/REVENDOR.md"), "utf8") : "";
  if (!/revendor\.mjs --check/.test(rev) || !/generate-bun-golden/.test(rev)) errors.push("REVENDOR.md missing required steps");
  for (const test of ["tests/compat/shim.test.mjs", "tests/differential/golden.test.mjs", "tests/node-runtime.test.mjs", "tests/revendor.test.mjs"]) if (!existsSync(join(root, test))) errors.push(`missing verification test ${test}`);
  return { ok: errors.length === 0, errors };
}
export function dryRunPlan(opts = {}) {
  return [
    `verify upstream source${opts.source ? ` at ${opts.source}` : ""} commit=${opts.commit ?? "(pinned 3ddf616)"} version=${opts.version ?? "2.12.0"} license=MIT-0`,
    "copy core/ snapshot (no core prose/semantic hand edits)",
    "re-apply enumerated compatibility patches (scripts/apply-compat-patches.mjs / catalogue-bun-api --write)",
    "regenerate compiled stage-graph.json/scope-grid.json (node core/tools/aidlc-graph.ts compile --check)",
    "regenerate Bun golden fixtures and run Node differential suite",
    "update UPSTREAM.md, core-compat-manifest.json, docs/DIVERGENCE-LOG.md",
  ];
}
export function applySyntheticPatch(opts) {
  const errors = [];
  if (opts.commit && opts.commit !== "3ddf616bceee11076d34d7617dadbbd5a9741282") errors.push(`unexpected commit ${opts.commit} (expected pinned 3ddf616bceee11076d34d7617dadbbd5a9741282)`);
  if (opts.version && opts.version !== "2.12.0") errors.push(`unexpected version ${opts.version}`);
  if (!opts.source || !existsSync(opts.source)) errors.push("source core snapshot directory not found");
  if (errors.length) return { ok: false, errors };
  const before = walk(opts.source).length;
  return { ok: true, files: before, plan: dryRunPlan(opts) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (args.includes("--check")) {
    const r = checkRepo();
    if (!r.ok) { console.error(r.errors.join("\n")); process.exit(1); }
    console.log("revendor check ok");
  } else if (args.includes("--dry-run") || args.includes("--source")) {
    const source = flag("--source");
    if (!source) {
      console.log(JSON.stringify({ ok: true, plan: dryRunPlan({ commit: flag("--commit"), version: flag("--version") }) }, null, 2));
      process.exit(0);
    }
    const r = applySyntheticPatch({ source, commit: flag("--commit"), version: flag("--version") });
    if (!r.ok) { console.error(r.errors.join("\n")); process.exit(1); }
    console.log(JSON.stringify({ ok: true, files: r.files, plan: r.plan }, null, 2));
  } else {
    console.log("Usage: node scripts/revendor.mjs --check | --dry-run [--source <dir> --commit <sha> --version <ver>]");
  }
}
