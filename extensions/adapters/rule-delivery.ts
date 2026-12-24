import { createHash } from "node:crypto";
import { buildStageRuleContext, recordRulesDelivered, rulesHeldForSession } from "./rules.ts";
import { getStage } from "./definitions.ts";

export interface StageContextBundle {
  stage: string;
  parts: Array<{ path: string; scope: string; content?: string }>;
  text: string;
  sources: string[];
  knowledgeLayers: Array<{ agent: string; dir: string; files: string[] }>;
  digest: string;
  promptPrefix: string;
  delivered: boolean;
}

function digestFor(ctxReturn: { stage: string; parts: Array<{ path: string; content?: string }>; knowledgeLayers: Array<{ agent: string; files: string[] }> }): string {
  const hash = createHash("sha256");
  hash.update(`stage:${ctxReturn.stage}\n`);
  for (const p of ctxReturn.parts) hash.update(`rule:${p.path}:${p.content ?? ""}\n`);
  for (const k of ctxReturn.knowledgeLayers) hash.update(`knowledge:${k.agent}:${k.files.join(",")}\n`);
  return hash.digest("hex");
}

export function prepareStageContext(opts: {
  projectDir: string;
  sessionId: string;
  stageSlug: string;
  space?: string;
  agentSlug?: string;
  delegated?: boolean;
  record?: boolean;
}): StageContextBundle {
  const ctx = buildStageRuleContext({
    projectDir: opts.projectDir,
    stageSlug: opts.stageSlug,
    space: opts.space,
    agentSlug: opts.agentSlug,
    isDelegated: opts.delegated,
  });
  const digest = digestFor(ctx);
  const promptPrefix = ctx.parts.length === 0
    ? ""
    : [
        `# AI-DLC stage rules for ${opts.stageSlug}`,
        ...ctx.parts.map((p) => `## Rule source: ${p.path}\n${p.content ?? ""}`),
        ...ctx.knowledgeLayers.map((k) => `## Knowledge layer: ${k.agent}\nFiles: ${k.files.join(", ")}`),
      ].join("\n\n");
  let delivered = false;
  if (opts.record !== false) {
    recordRulesDelivered(opts.projectDir, { sessionId: opts.sessionId, stageSlug: opts.stageSlug, digest });
    delivered = true;
  }
  return { stage: opts.stageSlug, parts: ctx.parts, text: ctx.text, sources: ctx.sources, knowledgeLayers: ctx.knowledgeLayers, digest, promptPrefix, delivered };
}

export function prepareDelegatedBrief(opts: {
  projectDir: string;
  sessionId: string;
  stageSlug: string;
  agentSlug?: string;
  brief: string;
  space?: string;
}): { briefWithRules: string; ruleSources: string[]; deliveryProof: { digest: string; delivered: boolean } } {
  const ctx = prepareStageContext({ ...opts, delegated: true });
  const rulesBlock = ctx.promptPrefix || `# AI-DLC stage rules for ${opts.stageSlug}\n(no stage rule layers resolved)`;
  return {
    briefWithRules: `${rulesBlock}\n\n# Agent brief\n${opts.brief}`,
    ruleSources: ctx.sources,
    deliveryProof: { digest: ctx.digest, delivered: ctx.delivered },
  };
}

export function rulesHeldForStage(opts: { projectDir: string; sessionId: string; stageSlug: string }): boolean {
  return rulesHeldForSession(opts.projectDir, opts.sessionId, opts.stageSlug);
}

export function ensureRulesBeforeStage(opts: {
  projectDir: string;
  sessionId: string;
  stageSlug: string;
  delegated?: boolean;
}): StageContextBundle {
  const stage = getStage(opts.stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${opts.stageSlug}`);
  const hasDeclaredRules = Array.isArray(stage.rules_in_context) && stage.rules_in_context.length > 0;
  const held = rulesHeldForStage(opts);
  if (hasDeclaredRules && !held) {
    throw new Error(`Rules for stage "${opts.stageSlug}" have not been delivered to session ${opts.sessionId}; prepare context before executing the stage.`);
  }
  const ctx = buildStageRuleContext({ projectDir: opts.projectDir, stageSlug: opts.stageSlug, isDelegated: opts.delegated });
  if (hasDeclaredRules && ctx.parts.length === 0) {
    throw new Error(`Rules for stage "${opts.stageSlug}" resolved empty; refusing to execute without rules.`);
  }
  return prepareStageContext({ ...opts, record: false });
}
