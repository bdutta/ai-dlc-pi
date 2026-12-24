import { createHash, randomBytes } from "node:crypto";
import { prepareDelegatedBrief } from "./rule-delivery.ts";
import { appendAuditRow } from "./state.ts";

export const HOST_MAX_DEPTH = 8;
export const DEFAULT_DEPTH_BUDGET = { maxDepth: 4 };
export const DEFAULT_MAX_ATTEMPTS = 2;

export function resolveDepthBudget(opts: { requestedDepth?: number; parentDepth?: number; maxDepth?: number } = {}): { parentDepth: number; nextDepth: number; maxDepth: number } {
  const parentDepth = opts.parentDepth ?? 0;
  const maxDepth = Math.min(opts.maxDepth ?? DEFAULT_DEPTH_BUDGET.maxDepth, HOST_MAX_DEPTH - 1);
  const nextDepth = parentDepth + 1;
  const requested = opts.requestedDepth ?? nextDepth;
  if (requested > maxDepth) throw new Error(`Child session depth budget exceeded: requested ${requested}, budget ${maxDepth}`);
  if (nextDepth >= HOST_MAX_DEPTH) throw new Error(`Child session depth hard cap ${HOST_MAX_DEPTH} reached`);
  return { parentDepth, nextDepth, maxDepth };
}

export function synthesizeBrief(opts: { directive?: any; stageSlug: string; agentSlug: string; projectDir: string; sessionId: string; space?: string }): { brief: string; rulesProof: any; ruleSources: string[] } {
  const directive = opts.directive ?? {};
  const taskLines = [
    `Stage: ${opts.stageSlug}`,
    `Agent: ${opts.agentSlug}`,
    `Mode: ${directive.mode ?? "subagent"}`,
    directive.unit ? `Unit: ${directive.unit}` : "",
    directive.pipeline ? `Pipeline: ${JSON.stringify(directive.pipeline)}` : "",
    `Task: perform the AI-DLC stage "${opts.stageSlug}" as ${opts.agentSlug} and return artifacts/receipt to the parent.`,
  ].filter(Boolean);
  const out = prepareDelegatedBrief({
    projectDir: opts.projectDir,
    sessionId: opts.sessionId,
    stageSlug: opts.stageSlug,
    agentSlug: opts.agentSlug,
    brief: taskLines.join("\n"),
    space: opts.space,
  });
  return { brief: out.briefWithRules, rulesProof: out.deliveryProof, ruleSources: out.ruleSources };
}

function receiptId(): string {
  return `${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
}

export function assertDelegatedRulesPresent(brief: string, proof: any): void {
  if (!proof || !proof.delivered || !proof.digest) throw new Error("Delegated brief is missing rule delivery proof");
  if (!brief.includes("AI-DLC stage rules")) throw new Error("Delegated brief is missing stage rules");
}

export function createChildSessionDispatcher(opts: {
  host: any;
  projectDir: string;
  sessionId: string;
  space?: string;
  env?: Record<string, string | undefined>;
  depthBudget?: { maxDepth?: number };
  maxAttempts?: number;
  parentDepth?: number;
}) {
  const maxAttempts = opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const host = opts.host;
  async function spawnChild(request: any): Promise<any> {
    if (typeof host?.newSession === "function") return host.newSession(request);
    if (typeof host?.fork === "function" && request.entryId) return host.fork(request.entryId, request);
    throw new Error("Host does not support child sessions (newSession/fork unavailable)");
  }
  async function dispatchOne(req: { stage: string; agent: string; mode?: string; directive?: any; unit?: string; link?: string; parentDepth?: number; siblingUnits?: string[]; attemptOffset?: number }): Promise<any> {
    if (!req.stage || !req.agent) throw new Error("Dispatch requires stage and agent");
    const depth = resolveDepthBudget({ parentDepth: req.parentDepth ?? opts.parentDepth ?? 0, maxDepth: opts.depthBudget?.maxDepth });
    const { brief, rulesProof, ruleSources } = synthesizeBrief({
      directive: req.directive, stageSlug: req.stage, agentSlug: req.agent,
      projectDir: opts.projectDir, sessionId: opts.sessionId, space: opts.space,
    });
    assertDelegatedRulesPresent(brief, rulesProof);
    const id = receiptId();
    appendAuditRow(opts.projectDir, {
      event: "SUBAGENT_DISPATCHED",
      fields: {
        Stage: req.stage, Agent: req.agent, Mode: req.mode ?? "subagent",
        ...(req.unit ? { Unit: req.unit } : {}), ...(req.link ? { Link: req.link } : {}),
        Receipt: id, Depth: String(depth.nextDepth), "Rules Digest": rulesProof.digest,
      },
    });
    let lastError: any = null;
    const attempts = req.attemptOffset ?? maxAttempts;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const childOpts = {
          brief, systemPrompt: brief, prompt: brief, stage: req.stage, agent: req.agent,
          depth: depth.nextDepth, receiptId: id,
          metadata: { stage: req.stage, agent: req.agent, unit: req.unit ?? null, link: req.link ?? null, attempt, receiptId: id, ruleDigest: rulesProof.digest },
        };
        const result = await spawnChild(childOpts);
        if (result && result.error) throw new Error(String(result.error));
        if (result && result.status === "failed") throw new Error(String(result.reason ?? "child failed"));
        appendAuditRow(opts.projectDir, {
          event: "SUBAGENT_COMPLETED",
          fields: {
            Stage: req.stage, Agent: req.agent, Outcome: "completed", Receipt: id, Attempts: String(attempt),
            ...(req.unit ? { Unit: req.unit } : {}), ...(req.link ? { Link: req.link } : {}),
          },
        });
        return { receiptId: id, status: "completed", attempts: attempt, result, ruleDigest: rulesProof.digest, ruleSources, depth: depth.nextDepth };
      } catch (error) {
        lastError = error;
      }
    }
    appendAuditRow(opts.projectDir, {
      event: "SUBAGENT_COMPLETED",
      fields: {
        Stage: req.stage, Agent: req.agent, Outcome: "failed", Receipt: id, Attempts: String(attempts),
        Error: String(lastError?.message ?? lastError).slice(0, 200),
        ...(req.unit ? { Unit: req.unit } : {}), ...(req.link ? { Link: req.link } : {}),
      },
    });
    return { receiptId: id, status: "failed", attempts, error: String(lastError?.message ?? lastError), ruleDigest: rulesProof.digest, depth: depth.nextDepth };
  }
  async function dispatch(req: any): Promise<any> {
    const directive = req.directive ?? {};
    const mode = req.mode ?? directive.mode ?? "subagent";
    const stage = req.stage ?? directive.stage;
    const baseAgent = directive.lead_agent ?? req.agent;
    if (mode === "pipeline") {
      const links = Array.isArray(directive.pipeline?.record) ? directive.pipeline.record : [];
      const results = [];
      for (const link of links) {
        const r = await dispatchOne({ stage, agent: link.agent ?? baseAgent, mode, link: link.link ?? link.name, directive, unit: req.unit, parentDepth: req.parentDepth });
        results.push(r);
        if (r.status !== "completed") return { mode, status: "failed", results, failedLink: link };
      }
      return { mode, status: "completed", results };
    }
    if (mode === "mob") {
      const agents = Array.isArray(directive.support_agents) && directive.support_agents.length > 0 ? directive.support_agents : ["aidlc-product-agent"];
      const results = [];
      for (const agent of agents) results.push(await dispatchOne({ stage, agent, mode, directive, unit: req.unit, parentDepth: req.parentDepth }));
      return { mode, status: results.every((r) => r.status === "completed") ? "completed" : "failed", results };
    }
    return { mode, status: "single", result: await dispatchOne({ stage, agent: baseAgent, mode, directive, unit: req.unit, parentDepth: req.parentDepth }) };
  }
  return { dispatch, dispatchOne, depthBudget: opts.depthBudget ?? DEFAULT_DEPTH_BUDGET };
}
