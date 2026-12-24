import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getStage } from "./definitions.ts";
import { prepareStageContext } from "./rule-delivery.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const VALID_MODES = ["inline", "subagent", "pipeline", "mob", "agent-team"] as const;
export type ExecutionMode = typeof VALID_MODES[number];

export function classifyDirectiveMode(directive: any): { mode: ExecutionMode; dispatched: boolean; kind: string } {
  const kind = String(directive?.kind ?? "");
  const mode = String(directive?.mode ?? (kind === "dispatch-subagent" ? "subagent" : "inline")) as ExecutionMode;
  if (!VALID_MODES.includes(mode)) throw new Error(`Unknown execution mode: ${mode}`);
  const dispatched = kind === "dispatch-subagent" || mode === "subagent" || mode === "pipeline" || mode === "mob" || mode === "agent-team";
  return { mode, dispatched, kind };
}

function agentPersona(agentSlug: string): { slug: string; path: string; content: string } | null {
  const file = join(ROOT, "core/agents", `${agentSlug}.md`);
  if (!existsSync(file)) return null;
  return { slug: agentSlug, path: file, content: readFileSync(file, "utf8") };
}

export function buildInlineContext(opts: { projectDir: string; sessionId: string; directive: any; stageSlug?: string; space?: string }) {
  const stageSlug = opts.stageSlug ?? opts.directive?.stage;
  if (!stageSlug) throw new Error("Inline context requires a stage slug");
  const stage = getStage(stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${stageSlug}`);
  const rules = prepareStageContext({ projectDir: opts.projectDir, sessionId: opts.sessionId, stageSlug, space: opts.space });
  const leadAgent = String(opts.directive?.lead_agent ?? stage.lead_agent ?? "");
  const supports = (opts.directive?.support_agents ?? stage.support_agents ?? []) as string[];
  const personas = [leadAgent, ...supports].filter(Boolean).map((a) => agentPersona(String(a))).filter(Boolean);
  const knowledgeLayers = rules.knowledgeLayers;
  const promptContext = [
    personas.map((p) => `# Persona: ${p.slug}\n${p.content}`).join("\n\n"),
    rules.promptPrefix,
  ].filter(Boolean).join("\n\n");
  return {
    mode: "inline" as const,
    stage: stageSlug,
    leadAgent,
    supportAgents: supports,
    rules,
    persona: personas[0] ?? null,
    personas,
    knowledgeLayers,
    interaction: { asksAllowed: true, userInteraction: true },
    promptContext,
  };
}

export async function routeExecutionMode(opts: {
  projectDir: string;
  sessionId: string;
  directive: any;
  stageSlug?: string;
  space?: string;
  dispatcher?: { dispatch: (req: any) => Promise<any> };
}) {
  const { mode, dispatched } = classifyDirectiveMode(opts.directive);
  if (!dispatched) return { mode, result: buildInlineContext(opts) };
  if (!opts.dispatcher) throw new Error(`Mode "${mode}" requires a child-session dispatcher`);
  const stageSlug = opts.stageSlug ?? opts.directive?.stage;
  const result = await opts.dispatcher.dispatch({ directive: opts.directive, stage: stageSlug, mode, sessionId: opts.sessionId });
  return { mode, result };
}
