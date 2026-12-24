import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateDirective, type Directive } from "../../core/tools/aidlc-directive.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE_PATH = resolve(HERE, "../../core/tools/aidlc-orchestrate.ts");

export interface RunEngineOptions {
  projectDir?: string;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

export interface EngineResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface ParsedDirective {
  directive: Directive;
  raw: string;
}

export function runEngine(args: readonly string[], opts: RunEngineOptions = {}): EngineResult {
  const argv = [ENGINE_PATH, ...args];
  if (opts.projectDir && !args.includes("--project-dir")) argv.push("--project-dir", opts.projectDir);
  const result = spawnSync(process.execPath, argv, {
    cwd: opts.projectDir ?? process.cwd(),
    env: { ...process.env, ...(opts.env ?? {}) },
    encoding: "utf8",
    timeout: opts.timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`engine failed to start: ${result.error.message}`);
  }
  const exitCode = result.status ?? 1;
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (exitCode !== 0) {
    throw new Error(`engine exited ${exitCode}: ${stderr.trim() || stdout.trim()}`);
  }
  return { exitCode, stdout, stderr };
}

export function parseDirectiveJson(raw: string): ParsedDirective {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`engine output is not valid JSON: ${(error as Error).message}`);
  }
  const validation = validateDirective(parsed);
  if (!validation.valid) {
    throw new Error(`engine emitted invalid directive: ${validation.errors.join("; ")}`);
  }
  return { directive: validation.data, raw };
}

function firstNonEmptyLine(stdout: string): string {
  const lines = stdout.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) throw new Error("engine emitted no directive on stdout");
  return lines[0];
}

export function nextDirective(opts: RunEngineOptions & { args?: readonly string[] } = {}): ParsedDirective & { result: EngineResult } {
  const result = runEngine(["next", ...(opts.args ?? [])], opts);
  const raw = firstNonEmptyLine(result.stdout);
  return { ...parseDirectiveJson(raw), result };
}

export function reportDirective(opts: RunEngineOptions & {
  stage: string;
  resultValue: string;
  unit?: string;
  reason?: string;
  extraArgs?: readonly string[];
}): ParsedDirective & { result: EngineResult } {
  const args = ["report", "--stage", opts.stage, "--result", opts.resultValue];
  if (opts.unit) args.push("--unit", opts.unit);
  if (opts.reason) args.push("--reason", opts.reason);
  if (opts.extraArgs) args.push(...opts.extraArgs);
  const result = runEngine(args, opts);
  const raw = firstNonEmptyLine(result.stdout);
  return { ...parseDirectiveJson(raw), result };
}

export interface ConductorHooks {
  forwardDirective(directive: Directive, raw: string): void | Promise<void>;
}

export interface ConductorOutcome {
  stage: string;
  resultValue: string;
  unit?: string;
  reason?: string;
  extraArgs?: readonly string[];
}

export async function runConductorStep(
  opts: RunEngineOptions & { outcome?: ConductorOutcome; args?: readonly string[] },
  hooks: ConductorHooks,
): Promise<{ forwarded: Directive; reported?: Directive; raw: string }> {
  const next = nextDirective(opts);
  await hooks.forwardDirective(next.directive, next.raw);
  if (!opts.outcome) return { forwarded: next.directive, raw: next.raw };
  const reported = reportDirective({
    ...opts,
    stage: opts.outcome.stage,
    resultValue: opts.outcome.resultValue,
    unit: opts.outcome.unit,
    reason: opts.outcome.reason,
    extraArgs: opts.outcome.extraArgs,
  });
  return { forwarded: next.directive, reported: reported.directive, raw: next.raw };
}
