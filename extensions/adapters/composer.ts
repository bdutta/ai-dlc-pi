import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listScopes } from "./definitions.ts";
import { validateApproval } from "./approval.ts";
import { renderStructuredQuestion, limitsForHarness } from "./questions.ts";

export function proposePlan(opts: { request: string; projectDir?: string }) {
  const r = opts.request.toLowerCase();
  const scopes = listScopes();
  const pick = (candidates: string[], fallback: string) => candidates.find((c) => scopes.includes(c)) ?? fallback;
  let scope = "feature";
  if (/\b(bug|fix|defect|crash)\b/.test(r)) scope = pick(["bugfix"], "feature");
  else if (/\brefactor|cleanup|clean up\b/.test(r)) scope = pick(["refactor"], "feature");
  else if (/\binfra|terraform|ci\/cd|pipeline\b/.test(r)) scope = pick(["infra"], "feature");
  else if (/\bsecurity|vulnerab|cve\b/.test(r)) scope = pick(["security-patch"], "feature");
  else if (/\bpoc|prototype|spike\b/.test(r)) scope = pick(["poc"], "feature");
  else if (/\bmvp\b/.test(r)) scope = pick(["mvp"], "feature");
  else if (/\benterprise|compliance|regulated\b/.test(r)) scope = pick(["enterprise"], "feature");
  else if (/\bworkshop|training\b/.test(r)) scope = pick(["workshop"], "feature");
  else if (/\bexpress|quick|fast\b/.test(r)) scope = pick(["express"], "feature");
  const depth = ["poc", "bugfix", "express"].includes(scope) ? "minimal" : ["enterprise", "security-patch"].includes(scope) ? "comprehensive" : "standard";
  const testStrategy = ["poc", "express"].includes(scope) ? "minimal" : ["enterprise", "security-patch"].includes(scope) ? "comprehensive" : "standard";
  const projectType = opts.projectDir && existsSync(join(opts.projectDir, "package.json")) ? "brownfield" : "greenfield";
  const rationale = `request matched scope ${scope}; depth ${depth}; test strategy ${testStrategy}; project ${projectType}`;
  return { ok: true, proposal: { scope, depth, testStrategy, projectType }, rationale, confidence: 0.8 };
}

export function formatComposerAsk(proposal: { scope: string; depth: string; testStrategy: string; projectType: string }) {
  const q = {
    question: `Proposed AI-DLC plan: scope=${proposal.scope}, depth=${proposal.depth}, test-strategy=${proposal.testStrategy}, project-type=${proposal.projectType}. Approve this plan?`,
    options: ["Approve proposal", "Request Changes"],
  };
  return { question: q, rendered: renderStructuredQuestion(q, limitsForHarness("pi")), proposal };
}

export function confirmComposerProposal(opts: { projectDir: string; proposal: any; messageId?: string; words?: string; expectedFingerprint?: string }) {
  const approval = validateApproval(opts.projectDir, { messageId: opts.messageId, words: opts.words ?? "Approve proposal", expectedFingerprint: opts.expectedFingerprint });
  if (!approval.ok) return { ok: false, code: approval.code, reason: approval.reason, approval };
  return { ok: true, approval };
}

export function applyConfirmedProposal(opts: { projectDir: string; proposal: { scope: string; depth: string; testStrategy: string; projectType?: string }; messageId?: string; words?: string }) {
  const confirmed = confirmComposerProposal({ projectDir: opts.projectDir, proposal: opts.proposal, messageId: opts.messageId, words: opts.words });
  if (!confirmed.ok) return { ok: false, error: confirmed.reason, code: confirmed.code };
  const settingsPath = join(opts.projectDir, "aidlc.settings.json");
  let settings: Record<string, unknown> = {};
  if (existsSync(settingsPath)) { try { settings = JSON.parse(readFileSync(settingsPath, "utf8")); } catch { settings = {}; } }
  const applied = { ...settings, scope: opts.proposal.scope, depth: opts.proposal.depth, testStrategy: opts.proposal.testStrategy, ...(opts.proposal.projectType ? { projectType: opts.proposal.projectType } : {}) };
  writeFileSync(settingsPath, JSON.stringify(applied, null, 2) + "\n");
  return { ok: true, applied };
}
