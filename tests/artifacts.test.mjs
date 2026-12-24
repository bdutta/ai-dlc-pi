import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import {
  artifactStageDir, writeArtifact, readArtifact, listArtifacts,
  validateRequiredSections, validateArtifact, requiredArtifactsForStage, stageArtifactPath,
} from "../extensions/adapters/artifacts.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-artifacts-"));
  const intent = "demo-12345678";
  const paths = ensureWorkspaceTree(dir, { intent });
  return { dir, intent, paths };
}

test("write/read/list artifacts under workspace record layout", () => {
  const { dir, intent } = setup();
  try {
    const rel = "inception/requirements-analysis/requirements.md";
    const abs = writeArtifact(dir, rel, "# Requirements\n\n## Overview\nok\n", { intent });
    assert.equal(abs, join(dir, "aidlc/spaces/default/intents", intent, rel));
    assert.equal(readArtifact(dir, rel, { intent }), "# Requirements\n\n## Overview\nok\n");
    writeArtifact(dir, rel, "# Requirements\n\n## Overview\nupdated\n", { intent });
    assert.match(readArtifact(dir, rel, { intent }), /updated/);
    assert.ok(listArtifacts(dir, { intent }).includes(rel));
    assert.equal(artifactStageDir(dir, { intent, stage: "requirements-analysis" }), join(dir, "aidlc/spaces/default/intents", intent, "inception/requirements-analysis"));
    assert.match(stageArtifactPath(dir, "requirements-analysis", "requirements", { intent }), /requirements\.md$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("artifact paths reject traversal and absolute paths", () => {
  const { dir, intent } = setup();
  try {
    assert.throws(() => writeArtifact(dir, "../evil.md", "x", { intent }), /escapes record root/);
    assert.throws(() => writeArtifact(dir, "/tmp/evil.md", "x", { intent }), /must be relative/);
    assert.throws(() => readArtifact(dir, "a/../../evil.md", { intent }), /escapes record root/);
    assert.throws(() => writeArtifact(dir, "x.md", "x", { intent: undefined, space: "nope" }), /No active intent/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("required-section and artifact validation pass/fail correctly", () => {
  const { dir, intent } = setup();
  try {
    const rel = "inception/requirements-analysis/requirements.md";
    assert.equal(validateRequiredSections("## Overview\n## Details\n", ["## Overview", "## Details"]).ok, true);
    const missing = validateRequiredSections("## Overview\n", ["## Overview", "## Details"]);
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.missing, ["## Details"]);
    assert.equal(validateArtifact(dir, rel, { intent, requiredHeadings: ["## Overview"] }).ok, false);
    writeArtifact(dir, rel, "## Overview\ncontent\n", { intent });
    const ok = validateArtifact(dir, rel, { intent, requiredHeadings: ["## Overview"] });
    assert.equal(ok.ok, true);
    assert.equal(ok.exists, true);
    const missingFile = validateArtifact(dir, "inception/missing/none.md", { intent });
    assert.equal(missingFile.ok, false);
    assert.equal(missingFile.exists, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("requiredArtifactsForStage maps stage produces to artifact filenames", () => {
  const reqs = requiredArtifactsForStage("requirements-analysis");
  assert.ok(reqs.some((r) => r.name === "requirements" && r.filename === "requirements.md"));
  assert.ok(reqs.some((r) => r.name === "requirements-analysis-questions"));
  const trace = requiredArtifactsForStage("units-generation");
  assert.ok(trace.some((r) => r.name === "traceability" && r.filename === "traceability.json"));
});
