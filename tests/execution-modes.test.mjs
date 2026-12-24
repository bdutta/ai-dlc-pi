import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { VALID_MODES, classifyDirectiveMode, buildInlineContext, routeExecutionMode } from "../extensions/adapters/execution-modes.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-modes-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [-] requirements-analysis — EXECUTE\n");
  return dir;
}

test("classifyDirectiveMode covers all modes", () => {
  assert.deepEqual(VALID_MODES, ["inline", "subagent", "pipeline", "mob", "agent-team"]);
  assert.equal(classifyDirectiveMode({ kind: "run-stage", mode: "inline" }).dispatched, false);
  for (const mode of ["subagent", "pipeline", "mob", "agent-team"]) {
    const r = classifyDirectiveMode({ kind: "run-stage", mode });
    assert.equal(r.mode, mode);
    assert.equal(r.dispatched, true);
  }
  assert.equal(classifyDirectiveMode({ kind: "dispatch-subagent", mode: "subagent" }).dispatched, true);
  assert.throws(() => classifyDirectiveMode({ kind: "run-stage", mode: "bogus" }), /Unknown execution mode/);
});

test("buildInlineContext includes rules, lead persona, knowledge layers and interaction", () => {
  const dir = setup();
  try {
    const ctx = buildInlineContext({ projectDir: dir, sessionId: "s1", directive: { stage: "requirements-analysis", lead_agent: "aidlc-product-agent" } });
    assert.equal(ctx.mode, "inline");
    assert.equal(ctx.rules.delivered, true);
    assert.ok(ctx.rules.parts.length >= 3);
    assert.ok(ctx.persona);
    assert.equal(ctx.persona.slug, "aidlc-product-agent");
    assert.match(ctx.persona.content, /product/i);
    assert.ok(ctx.knowledgeLayers.length >= 1);
    assert.equal(ctx.interaction.userInteraction, true);
    assert.match(ctx.promptContext, /Persona: aidlc-product-agent/);
    assert.match(ctx.promptContext, /AI-DLC stage rules/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("routeExecutionMode keeps inline local and routes dispatched modes to injected dispatcher", async () => {
  const dir = setup();
  try {
    const inline = await routeExecutionMode({ projectDir: dir, sessionId: "s1", directive: { kind: "run-stage", mode: "inline", stage: "requirements-analysis" } });
    assert.equal(inline.mode, "inline");
    assert.ok(inline.result.rules);
    let seen = null;
    const dispatcher = { async dispatch(req) { seen = req; return { ok: true }; } };
    const sub = await routeExecutionMode({ projectDir: dir, sessionId: "s1", directive: { kind: "run-stage", mode: "subagent", stage: "requirements-analysis", lead_agent: "aidlc-product-agent" }, dispatcher });
    assert.equal(sub.mode, "subagent");
    assert.equal(seen.mode, "subagent");
    assert.equal(seen.stage, "requirements-analysis");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
