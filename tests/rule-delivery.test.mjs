import test from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { readAuditShards } from "../extensions/adapters/state.ts";
import {
  prepareStageContext, prepareDelegatedBrief, rulesHeldForStage, ensureRulesBeforeStage,
} from "../extensions/adapters/rule-delivery.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-rule-delivery-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  appendFileSync(join(paths.spaceRoot, "memory/project.md"), "\n<!-- delivery-marker -->\n");
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] requirements-analysis — EXECUTE\n");
  return dir;
}

test("prepareStageContext includes all rules layers, knowledge layers, deterministic digest and delivery proof", () => {
  const dir = setup();
  try {
    const ctx = prepareStageContext({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" });
    assert.deepEqual(ctx.parts.map((p) => p.scope), ["org", "team", "project", "phase"]);
    assert.ok(ctx.text.includes("delivery-marker"));
    assert.ok(ctx.knowledgeLayers.length >= 1);
    assert.match(ctx.digest, /^[0-9a-f]{64}$/);
    assert.ok(ctx.promptPrefix.includes("AI-DLC stage rules"));
    assert.equal(ctx.delivered, true);
    assert.equal(rulesHeldForStage({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" }), true);
    assert.equal(rulesHeldForStage({ projectDir: dir, sessionId: "s2", stageSlug: "requirements-analysis" }), false);
    const again = prepareStageContext({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" });
    assert.equal(again.digest, ctx.digest);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareDelegatedBrief prepends full rules text and sources before brief", () => {
  const dir = setup();
  try {
    const brief = "Build the requirements artifact for stage requirements-analysis.";
    const out = prepareDelegatedBrief({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis", agentSlug: "aidlc-product-agent", brief });
    assert.ok(out.briefWithRules.indexOf("AI-DLC stage rules") < out.briefWithRules.indexOf(brief));
    assert.ok(out.briefWithRules.includes("delivery-marker"));
    assert.ok(out.ruleSources.some((s) => s.endsWith("project.md")));
    assert.ok(out.ruleSources.some((s) => s.endsWith("phases/inception.md")));
    assert.equal(out.deliveryProof.delivered, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensureRulesBeforeStage fails closed until rules are delivered", () => {
  const dir = setup();
  try {
    assert.throws(() => ensureRulesBeforeStage({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" }), /have not been delivered/);
    prepareStageContext({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" });
    const ctx = ensureRulesBeforeStage({ projectDir: dir, sessionId: "s1", stageSlug: "requirements-analysis" });
    assert.ok(ctx.parts.length > 0);
    assert.equal(ctx.delivered, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
