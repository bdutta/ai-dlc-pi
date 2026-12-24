import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadStageGraph, loadScopeGrid, listPhases, listStages, listScopes,
  listAgents, listKnowledgeLayers, getStage, getScope, resolveStageDefinitionsForScope,
} from "../extensions/adapters/definitions.ts";

test("definition loaders expose all phases/stages/scopes/agents/knowledge layers", () => {
  assert.equal(listPhases().length, 5);
  assert.deepEqual(listPhases(), ["initialization", "ideation", "inception", "construction", "operation"]);
  assert.equal(listStages().length, 33);
  assert.equal(loadStageGraph().length, 33);
  assert.equal(listScopes().length, 11);
  assert.equal(Object.keys(loadScopeGrid()).length, 11);
  assert.equal(listAgents().length, 14);
  assert.equal(listKnowledgeLayers().length, 14);
});

test("getStage/getScope and scope resolution return expected definitions", () => {
  const stage = getStage("requirements-analysis");
  assert.ok(stage);
  assert.equal(stage.phase, "inception");
  assert.ok(getScope("feature"));
  const rows = resolveStageDefinitionsForScope("bugfix");
  assert.equal(rows.length, 33);
  assert.ok(rows.some((r) => r.grid === "EXECUTE"));
  assert.ok(rows.some((r) => r.grid === "SKIP"));
});

test("loaders are cwd-independent", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-defs-cwd-"));
  const prev = process.cwd();
  try {
    process.chdir(dir);
    assert.equal(loadStageGraph().length, 33);
    assert.equal(listScopes().length, 11);
    assert.equal(getStage("requirements-analysis")?.slug, "requirements-analysis");
  } finally {
    process.chdir(prev);
    rmSync(dir, { recursive: true, force: true });
  }
});
