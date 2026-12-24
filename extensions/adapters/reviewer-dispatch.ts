import { createChildSessionDispatcher, assertDelegatedRulesPresent, synthesizeBrief } from "./dispatcher.ts";
import { appendAuditRow } from "./state.ts";

export interface ReviewerDispatchRecord {
  reviewer: string;
  unit: string;
  stage: string;
  exempt: string[];
}

export function buildReviewerDispatchRecord(opts: { reviewer: string; unit: string; stage: string; exempt?: string[] }): ReviewerDispatchRecord {
  if (!opts.reviewer || !opts.unit) throw new Error("Reviewer dispatch requires reviewer and unit");
  return { reviewer: opts.reviewer, unit: opts.unit, stage: opts.stage ?? "", exempt: [...(opts.exempt ?? [])] };
}

export function assertReviewerIsolation(opts: {
  dispatch: ReviewerDispatchRecord;
  toolAllowlist: readonly string[];
  cwd: string;
  requestedPath?: string;
  siblingUnits?: readonly string[];
}): void {
  const forbiddenTools = ["Write", "Edit", "Bash", "MultiEdit", "apply_patch"];
  for (const tool of opts.toolAllowlist) {
    if (forbiddenTools.includes(tool)) throw new Error(`Reviewer tool allowlist cannot include mutation/dispatch tool "${tool}"`);
  }
  if (!opts.cwd || opts.cwd.split(/[\\/]/).includes("..")) throw new Error("Reviewer cwd must be a scoped directory");
  const siblings = opts.siblingUnits ?? [];
  if (opts.requestedPath) {
    const normalized = opts.requestedPath.replace(/\\/g, "/");
    const exempt = opts.dispatch.exempt.some((e) => normalized.includes(e.replace(/\\/g, "/")));
    if (!exempt) {
      for (const sibling of siblings) {
        if (sibling !== opts.dispatch.unit && normalized.includes(`/${sibling}/`)) {
          throw new Error(`Reviewer scope violation: path "${opts.requestedPath}" reaches sibling unit "${sibling}" outside unit "${opts.dispatch.unit}"`);
        }
      }
      if (normalized.includes("/construction/") && !normalized.includes(`/${opts.dispatch.unit}/`) && !normalized.includes(`/${opts.unit}/`)) {
        throw new Error(`Reviewer scope violation: requested path "${opts.requestedPath}" is outside reviewer unit "${opts.dispatch.unit}"`);
      }
    }
  }
}

export function createReviewerDispatcher(opts: {
  host: any;
  projectDir: string;
  sessionId: string;
  space?: string;
  depthBudget?: { maxDepth?: number };
  maxAttempts?: number;
}) {
  async function dispatchReviewer(req: { reviewer: string; unit: string; stage: string; exempt?: string[]; siblingUnits?: string[]; brief?: string; directive?: any }) {
    const record = buildReviewerDispatchRecord(req);
    const toolAllowlist = ["Read", "Grep", "Glob", "view_image"];
    const cwd = `${opts.projectDir}/reviewer-scope/${record.unit}`;
    assertReviewerIsolation({ dispatch: record, toolAllowlist, cwd, siblingUnits: req.siblingUnits });
    const synthesized = synthesizeBrief({
      directive: { ...(req.directive ?? {}), unit: record.unit, reviewer: record.reviewer },
      stageSlug: req.stage,
      agentSlug: req.reviewer,
      projectDir: opts.projectDir,
      sessionId: opts.sessionId,
      space: opts.space,
    });
    assertDelegatedRulesPresent(synthesized.brief, synthesized.rulesProof);
    const scopeBrief = [
      `Reviewer: ${record.reviewer}`,
      `Unit: ${record.unit}`,
      `Stage: ${record.stage}`,
      `Exempt: ${record.exempt.join(", ") || "(none)"}`,
      `Tool allowlist: ${toolAllowlist.join(", ")}`,
      `Scoped cwd: ${cwd}`,
    ].join("\n");
    const brief = `${synthesized.brief}\n\n# Reviewer scope\n${scopeBrief}\n${req.brief ?? ""}`;
    let isolationOptionsSeen: any = null;
    let parentObserved = false;
    const wrappedHost = {
      async newSession(childOpts: any) {
        childOpts = {
          ...childOpts,
          brief,
          prompt: brief,
          systemPrompt: brief,
          toolAllowlist,
          allowedTools: toolAllowlist,
          cwd,
          dispatchRecord: record,
        };
        isolationOptionsSeen = childOpts;
        const result = await opts.host.newSession(childOpts);
        if (result?.selfReported === true && result?.observed !== true) {
          throw new Error("child self-reported completion is not accepted; parent must observe result");
        }
        parentObserved = true;
        return result;
      },
    };
    const dispatcher = createChildSessionDispatcher({ host: wrappedHost, projectDir: opts.projectDir, sessionId: opts.sessionId, space: opts.space, depthBudget: opts.depthBudget, maxAttempts: opts.maxAttempts ?? 1 });
    const result = await dispatcher.dispatch({ stage: req.stage, agent: req.reviewer, mode: "subagent", directive: { mode: "subagent", lead_agent: req.reviewer, unit: req.unit }, unit: req.unit });
    return { record, brief, toolAllowlist, cwd, optionsSeen: isolationOptionsSeen, parentObserved, result };
  }
  return { dispatchReviewer };
}
