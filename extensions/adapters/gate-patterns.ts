import { getStage } from "./definitions.ts";
import { validateApproval, type ApprovalRequest, type ApprovalValidation } from "./approval.ts";

export type GatePattern = "two-option" | "approve-and-add" | "final-stage" | "build-and-test-loop-back";

export function classifyGatePattern(opts: { stage?: string; phase?: string; directive?: any; state?: any }): GatePattern {
  const stageSlug = opts.stage ?? opts.directive?.stage ?? "";
  const stageDef = stageSlug ? getStage(stageSlug) : undefined;
  const phase = opts.phase ?? stageDef?.phase ?? "";
  if (stageSlug === "build-and-test" || opts.directive?.gate_pattern === "build-and-test-loop-back") return "build-and-test-loop-back";
  if (stageSlug === "feedback-optimization" || stageDef?.number === "4.7" || opts.directive?.final_stage === true) return "final-stage";
  if (phase === "ideation" || phase === "inception") return "approve-and-add";
  return "two-option";
}

export function expectedGateChoices(pattern: GatePattern): string[] {
  switch (pattern) {
    case "two-option": return ["Approve", "Request Changes"];
    case "approve-and-add": return ["Approve", "Request Changes", "Approve and Add"];
    case "final-stage": return ["Approve", "Request Changes"];
    case "build-and-test-loop-back": return ["Pass", "Fix and Retry"];
  }
}

export interface GatePatternRequest {
  directive: any;
  stage?: string;
  phase?: string;
  state?: any;
  approval?: ApprovalValidation;
  approvalRequest?: ApprovalRequest;
  projectDir?: string;
  approvalOptions?: { intent?: string; space?: string };
}

export interface GatePatternValidation {
  ok: boolean;
  pattern: GatePattern;
  expectedChoices: string[];
  errors: string[];
  approval?: ApprovalValidation;
}

function choiceLabels(directive: any): string[] {
  const raw = Array.isArray(directive?.choices) ? directive.choices : Array.isArray(directive?.options) ? directive.options : [];
  return raw.map((c: any) => typeof c === "string" ? c : String(c?.label ?? c?.name ?? ""));
}

export function validateGatePattern(req: GatePatternRequest): GatePatternValidation {
  const pattern = classifyGatePattern({ stage: req.stage, phase: req.phase, directive: req.directive, state: req.state });
  const expected = expectedGateChoices(pattern);
  const errors: string[] = [];
  const d = req.directive ?? {};
  if (d.kind && d.kind !== "run-stage" && d.kind !== "present-gate" && d.kind !== "ask") {
    errors.push(`gate directive kind "${d.kind}" is not a gate-bearing directive`);
  }
  if (d.gate !== true && d.gate !== "unresolved") errors.push("gate directive does not declare an active gate");
  const labels = choiceLabels(d);
  if (labels.length === 0) {
    errors.push(`gate pattern ${pattern} requires choices ${expected.join(", ")}`);
  } else {
    for (const choice of expected) {
      const found = labels.some((label) => label === choice || label.toLowerCase().includes(choice.toLowerCase()));
      if (!found) errors.push(`gate pattern ${pattern} missing expected choice "${choice}"`);
    }
    if (pattern === "two-option" && labels.length !== 2) errors.push(`two-option gate must have exactly 2 choices, got ${labels.length}`);
  }
  let approval = req.approval;
  if (!approval && req.approvalRequest) {
    if (!req.projectDir) errors.push("approvalRequest requires projectDir for recorded approval validation");
    else approval = validateApproval(req.projectDir, req.approvalRequest, req.approvalOptions ?? {});
  }
  if (!approval) {
    errors.push("gate approval requires a recorded human approval (missing approval evidence)");
  } else if (!approval.ok) {
    errors.push(`gate approval refused (${approval.code ?? "invalid"}): ${approval.reason ?? "not a recorded human approval"}`);
  }
  return { ok: errors.length === 0, pattern, expectedChoices: expected, errors, approval };
}

export function gateTransitionForChoice(pattern: GatePattern, choice: string): "approved" | "rejected" | "revised" | "loop-back" {
  const c = choice.toLowerCase();
  if (pattern === "build-and-test-loop-back") return c.includes("retry") || c.includes("fix") || c.includes("request") ? "loop-back" : "approved";
  if (c.includes("request") || c.includes("reject")) return "rejected";
  if (c.includes("revise")) return "revised";
  return "approved";
}
