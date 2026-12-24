import test from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import {
  resolveRulesForStage, listKnowledgeLayers, resolveKnowledgeForAgent,
  buildStageRuleContext, recordRulesDelivered, rulesHeldForSession, clearRulesDelivery,
} from "../extensions/adapters/rules.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function setupWithMemory() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-rules-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  appendFileSync(join(paths.spaceRoot, "memory/project.md"), "\n<!-- marker: project-layer -->\n");
  appendFileSync(join(paths.spaceRoot, "memory/phases/inception.md"), "\n<!-- marker: inception-phase -->\n");
  return { dir, paths };
}

test("resolveRulesForStage returns org/team/project/phase layers in order", () => {
  const { dir, paths } = setupWithMemory();
  try {
    const parts = resolveRulesForStage("requirements-analysis", { projectDir: dir });
    assert.deepEqual(parts.map((p) => p.scope), ["org", "team", "project", "phase"]);
    assert.ok(parts.some((p) => p.path.endsWith("org.md")));
    assert.ok(parts.some((p) => p.path.endsWith("team.md")));
    assert.ok(parts.some((p) => p.path.endsWith("project.md") && p.content.includes("project-layer")));
    assert.ok(parts.some((p) => p.path.endsWith("phases/inception.md") && p.content.includes("inception-phase")));
    assert.ok(paths.spaceRoot.includes("aidlc/spaces/default"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("knowledge layers resolve and buildStageRuleContext includes rules + knowledge", () => {
  assert.equal(listKnowledgeLayers().length, 14);
  const arch = resolveKnowledgeForAgent("aidlc-architect-agent");
  assert.equal(arch.agent, "aidlc-architect-agent");
  assert.ok(arch.files.includes("architecture-guide.md"));
  assert.ok(arch.shared.includes("ai-dlc-principles.md"));
  const { dir } = setupWithMemory();
  try {
    const ctx = buildStageRuleContext({ projectDir: dir, stageSlug: "requirements-analysis", isDelegated: true });
    assert.ok(ctx.parts.length >= 3);
    assert.ok(ctx.sources.length >= 3);
    assert.ok(ctx.text.includes("project-layer"));
    assert.ok(ctx.knowledgeLayers.length >= 1);
    assert.ok(ctx.knowledgeLayers.some((l) => l.agent === "aidlc-product-agent"));
    assert.equal(ctx.delegated, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rules delivery tracking marks sessions held and clears cleanly", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-rules-held-"));
  try {
    ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    assert.equal(rulesHeldForSession(dir, "sess-1"), false);
    recordRulesDelivered(dir, { sessionId: "sess-1", stageSlug: "requirements-analysis", digest: "abc" });
    assert.equal(rulesHeldForSession(dir, "sess-1"), true);
    assert.equal(rulesHeldForSession(dir, "sess-1", "requirements-analysis"), true);
    assert.equal(rulesHeldForSession(dir, "sess-1", "units-generation"), false);
    assert.equal(rulesHeldForSession(dir, "other"), false);
    clearRulesDelivery(dir, "sess-1");
    assert.equal(rulesHeldForSession(dir, "sess-1"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
