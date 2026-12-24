import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { writeArtifact, stageArtifactPath } from "../extensions/adapters/artifacts.ts";
import {
  listSensors, resolveSensorsForStageId, sensorsEnabledForIntent, runStageSensors, formatGateFindings,
} from "../extensions/adapters/sensors.ts";

test("all six deterministic sensors load and stage bindings resolve", () => {
  const sensors = listSensors();
  assert.equal(sensors.length, 6);
  assert.deepEqual(sensors.map((s) => s.id).sort(), [
    "claim-sources", "linter", "required-sections", "traceability", "type-check", "upstream-coverage",
  ]);
  assert.deepEqual(resolveSensorsForStageId("requirements-analysis"), ["required-sections", "upstream-coverage"]);
  const units = resolveSensorsForStageId("units-generation");
  assert.ok(units.includes("required-sections"));
  assert.ok(units.includes("traceability"));
  assert.ok(resolveSensorsForStageId("functional-design").includes("type-check"));
  assert.ok(resolveSensorsForStageId("functional-design").includes("linter"));
  assert.ok(resolveSensorsForStageId("intent-capture").includes("claim-sources"));
});

test("sensor toggle per intent is honored via state or override", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-sensors-toggle-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    assert.equal(sensorsEnabledForIntent(dir, { intent }), true);
    writeFileSync(paths.stateFile, "# State\n\n## Scope Configuration\n- **Sensors**: off (set by you)\n");
    assert.equal(sensorsEnabledForIntent(dir, { intent }), false);
    assert.equal(sensorsEnabledForIntent(dir, { intent, override: true }), true);
    const off = runStageSensors({ projectDir: dir, intent, stageSlug: "requirements-analysis" });
    assert.equal(off.enabled, false);
    assert.ok(off.results.every((r) => r.skipped));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("required-sections sensor fails missing template sections and passes when present", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-sensors-run-"));
  try {
    const intent = "demo-12345678";
    const paths = ensureWorkspaceTree(dir, { intent });
    mkdirSync(join(paths.spaceRoot, "memory/templates"), { recursive: true });
    writeFileSync(join(paths.spaceRoot, "memory/templates/requirements.md"), "## Overview\n\n## Details\n");
    const rel = "inception/requirements-analysis/requirements.md";
    writeArtifact(dir, rel, "## Overview\ncontent\n", { intent });
    const artifactAbs = stageArtifactPath(dir, "requirements-analysis", "requirements", { intent });
    const failed = runStageSensors({ projectDir: dir, intent, stageSlug: "requirements-analysis", artifacts: [artifactAbs] });
    assert.equal(failed.enabled, true);
    const required = failed.results.find((r) => r.id === "required-sections");
    assert.equal(required.pass, false);
    assert.match(formatGateFindings(failed.results), /required-sections/);
    writeArtifact(dir, rel, "## Overview\ncontent\n\n## Details\nmore\n", { intent });
    const passed = runStageSensors({ projectDir: dir, intent, stageSlug: "requirements-analysis", artifacts: [artifactAbs] });
    assert.equal(passed.results.find((r) => r.id === "required-sections").pass, true);
    assert.equal(passed.gateBlocking, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
