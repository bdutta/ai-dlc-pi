import { deriveStateFromDisk } from "../adapters/state.ts";
import { nextDirective } from "../adapters/conductor.ts";

export interface ParsedAidlcArgs {
  command: "help" | "version" | "status" | "init" | "doctor" | "resume" | "compose" | "run" | "error";
  request: string;
  flags: { stage?: string; phase?: string; scope?: string; depth?: string; testStrategy?: string; projectType?: string; resume?: boolean; compose?: boolean; status?: boolean; init?: boolean; doctor?: boolean };
  error?: string;
}

const HELP = `Usage: /aidlc <request> [flags]
Flags: --status, --stage <slug>, --phase <phase>, --scope <scope>, --depth <minimal|standard|comprehensive>,
--test-strategy <minimal|standard|comprehensive>, --project-type <greenfield|brownfield>, --resume, --help, --version, compose
Bootstrap fallback: /aidlc init (or standalone node bin/aidlc init)`;

export function parseAidlcArgs(input: string | string[] | undefined): ParsedAidlcArgs {
  const tokens = Array.isArray(input) ? input : String(input ?? "").match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, "")) ?? [];
  if (tokens.length === 0) return { command: "help", request: "", flags: {} };
  if (tokens[0] === "smoke") return { command: "version", request: "", flags: {} };
  if (tokens[0] === "init") return { command: "init", request: tokens.slice(1).join(" "), flags: { init: true } };
  const flags: ParsedAidlcArgs["flags"] = {};
  const words: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const need = (name: string): string | null => {
      const next = tokens[++i];
      if (next === undefined || next.startsWith("--")) return null;
      return next;
    };
    if (t === "--help" || t === "-h") return { command: "help", request: "", flags };
    if (t === "--version") return { command: "version", request: "", flags };
    if (t === "--status") { flags.status = true; continue; }
    if (t === "--resume") { flags.resume = true; continue; }
    if (t === "--doctor") { flags.doctor = true; continue; }
    if (t === "compose" || t === "--compose") { flags.compose = true; continue; }
    if (t === "--stage" || t === "--phase" || t === "--scope" || t === "--depth" || t === "--test-strategy" || t === "--project-type") {
      const v = need(t);
      if (v === null) return { command: "error", request: "", flags, error: `${t} requires a value` };
      if (t === "--stage") flags.stage = v;
      else if (t === "--phase") flags.phase = v;
      else if (t === "--scope") flags.scope = v;
      else if (t === "--depth") flags.depth = v;
      else if (t === "--test-strategy") flags.testStrategy = v;
      else flags.projectType = v;
      continue;
    }
    if (t.startsWith("--")) return { command: "error", request: "", flags, error: `Unknown flag: ${t}\n${HELP}` };
    words.push(t);
  }
  const request = words.join(" ");
  if (flags.doctor) return { command: "doctor", request, flags };
  if (flags.status) return { command: "status", request, flags };
  if (flags.compose) return { command: "compose", request, flags };
  if (flags.resume && request === "") return { command: "resume", request, flags };
  return { command: "run", request, flags };
}

export function engineArgsFor(parsed: ParsedAidlcArgs): string[] {
  const args = ["next"];
  if (parsed.flags.resume) args.push("--resume");
  if (parsed.flags.compose) { args.push("compose", parsed.request); return args; }
  if (parsed.flags.stage) args.push("--stage", parsed.flags.stage);
  if (parsed.flags.phase) args.push("--phase", parsed.flags.phase);
  if (parsed.flags.scope) args.push("--scope", parsed.flags.scope);
  if (parsed.flags.depth) args.push("--depth", parsed.flags.depth);
  if (parsed.flags.testStrategy) args.push("--test-strategy", parsed.flags.testStrategy);
  if (parsed.flags.projectType) args.push("--project-type", parsed.flags.projectType);
  if (parsed.request) args.push(parsed.request);
  return args;
}

export async function runAidlcCommand(input: string | string[] | undefined, opts: { projectDir: string; sessionId?: string; harness?: "pi" | "pig"; env?: Record<string, string | undefined>; nextDirective?: (args: string[], o: any) => any }) {
  const parsed = parseAidlcArgs(input);
  if (parsed.command === "help") return { ok: true, output: HELP, parsed };
  if (parsed.command === "version") return { ok: true, output: "ai-dlc 1.0.0 (upstream AI-DLC 2.12.0)", parsed };
  if (parsed.command === "error") return { ok: false, output: parsed.error ?? "invalid arguments", parsed };
  if (parsed.command === "status") {
    const state = deriveStateFromDisk(opts.projectDir);
    if (!state.exists || !state.parsed) return { ok: true, output: "AI-DLC: no active workflow", parsed };
    const p = state.parsed;
    return { ok: true, output: `AI-DLC status: stage=${p.activeStage ?? "none"} scope=${p.scope ?? "unknown"} completed=${p.completedStages.length}/${p.stageOrder.length}`, parsed };
  }
  if (parsed.command === "init") {
    const { initProject } = await import("../adapters/bootstrap.ts");
    const res = initProject({ projectDir: opts.projectDir, harness: opts.harness });
    return { ok: res.ok, output: `AI-DLC init complete: ${res.created.length} created, ${res.updated.length} updated`, parsed, result: res };
  }
  if (parsed.command === "doctor") {
    const { runDoctor, formatDoctorReport } = await import("../adapters/doctor.ts");
    const res = runDoctor({ projectDir: opts.projectDir, harness: opts.harness ?? "pi", env: opts.env });
    return { ok: res.ok, output: formatDoctorReport(res), parsed, result: res };
  }
  const args = engineArgsFor(parsed);
  const runner = opts.nextDirective ?? ((a: string[], o: any) => nextDirective({ ...o, args: a.slice(1) }));
  const next = runner(args, { projectDir: opts.projectDir, env: opts.env });
  return { ok: true, output: next.raw ?? JSON.stringify(next.directive), directive: next.directive, parsed };
}
