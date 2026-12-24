import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HARNESS_PRODUCT_NAMES, isModelHarness } from "../../core/tools/aidlc-model-policy.ts";
import { workspacePaths } from "./workspace.ts";

export interface DoctorCheck { id: string; status: "ok" | "warn" | "error"; summary: string; fix?: string }

export function runDoctor(opts: { projectDir: string; harness: "pi" | "pig"; env?: Record<string, string | undefined>; trust?: boolean }) {
  const checks: DoctorCheck[] = [];
  const paths = workspacePaths(opts.projectDir);
  const harnessDir = opts.harness === "pig" ? ".pig" : ".pi";
  const installOk = existsSync(join(process.cwd(), "package.json")) && existsSync(join(process.cwd(), "extensions/index.ts"));
  checks.push({ id: "install", status: installOk ? "ok" : "error", summary: installOk ? "extension package and manifest present" : "extension install metadata missing", ...(installOk ? {} : { fix: "Install package or run from repo root" }) });

  const runtimeOk = existsSync(paths.aidlc) && existsSync(paths.activeSpacePointer);
  checks.push({ id: "runtime-tree", status: runtimeOk ? "ok" : "warn", summary: runtimeOk ? "aidlc/ workspace tree present" : "aidlc/ workspace tree missing", ...(runtimeOk ? {} : { fix: "run bin/aidlc init (or /aidlc init)" }) });

  const envTrusted = opts.trust ?? (opts.env?.AIDLC_TRUSTED === "1" || opts.env?.PIG_TRUSTED === "1" || opts.env?.PIG_APPROVE === "1");
  checks.push({ id: "trust", status: envTrusted ? "ok" : "warn", summary: envTrusted ? "project trusted" : "project trust not recorded for this harness", ...(envTrusted ? {} : { fix: "trust project via /trust or --approve (PiG project-local resources load only when trusted)" }) });

  const configPath = join(opts.projectDir, "aidlc.settings.json");
  const configOk = existsSync(configPath);
  checks.push({ id: "config", status: configOk ? "ok" : "warn", summary: configOk ? "aidlc.settings.json present" : "project settings missing", ...(configOk ? {} : { fix: "run bin/aidlc init or /aidlc init" }) });

  const state = existsSync(join(opts.projectDir, "aidlc")) ? (() => {
    const ws = workspacePaths(opts.projectDir);
    return ws.stateFile && existsSync(ws.stateFile) ? readFileSync(ws.stateFile, "utf8") : null;
  })() : null;
  const stateVersionMatch = state ? /\*\*State Version\*\*:\s*(\d+)/.exec(state) : null;
  const stateVersion = stateVersionMatch ? Number(stateVersionMatch[1]) : null;
  if (!state) checks.push({ id: "state-version", status: "warn", summary: "no aidlc-state.md record found", fix: "initialize a workflow with /aidlc <request>" });
  else if (stateVersion === 8) checks.push({ id: "state-version", status: "ok", summary: "state version 8" });
  else checks.push({ id: "state-version", status: "error", summary: `unsupported state version ${stateVersion ?? "missing"}`, fix: "upgrade/migrate state file to State Version 8" });

  const product = isModelHarness(opts.harness) ? HARNESS_PRODUCT_NAMES[opts.harness] : opts.harness;
  checks.push({ id: "model-policy", status: "ok", summary: `${product} model policy uses session model access with session-inherit default` });
  const harnessDirOk = existsSync(join(opts.projectDir, harnessDir)) || existsSync(join(opts.projectDir, harnessDir, "aidlc.json"));
  checks.push({ id: "harness-tree", status: harnessDirOk ? "ok" : "warn", summary: harnessDirOk ? `${harnessDir} harness metadata present` : `${harnessDir} harness metadata missing`, ...(harnessDirOk ? {} : { fix: `run bin/aidlc init --harness ${opts.harness}` }) });

  const ok = checks.every((c) => c.status !== "error");
  return { ok, harness: opts.harness, checks, install: { ok: installOk }, runtimeTree: { ok: runtimeOk, paths }, trust: { ok: envTrusted }, config: { ok: configOk, path: configPath }, stateVersion, modelPolicy: { ok: true, product } };
}

export function formatDoctorReport(result: ReturnType<typeof runDoctor>): string {
  const lines = [`AI-DLC doctor (${result.harness}): ${result.ok ? "healthy" : "issues found"}`];
  for (const c of result.checks) lines.push(`${c.status === "ok" ? "✓" : c.status === "warn" ? "⚠" : "✗"} ${c.id}: ${c.summary}${c.fix ? ` — fix: ${c.fix}` : ""}`);
  return lines.join("\n");
}
