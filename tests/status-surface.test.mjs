import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { progressSummary, formatStatusLine, pushStatusToHost, statusWidgetLines } from "../extensions/adapters/status.ts";

test("progressSummary computes stage/phase/count/percent/unit progress", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-status-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    writeFileSync(paths.stateFile, "# State\n\n## Runtime State\n- **Current Unit**: unit-a\n\n## Stage Progress\n- [x] workspace-scaffold — EXECUTE\n- [x] workspace-detection — EXECUTE\n- [-] requirements-analysis — EXECUTE\n- [ ] units-generation — EXECUTE\n");
    const s = progressSummary(dir);
    assert.equal(s.hasWorkflow, true);
    assert.equal(s.stage, "requirements-analysis");
    assert.equal(s.phase, "inception");
    assert.equal(s.completedStages, 2);
    assert.equal(s.totalStages, 4);
    assert.equal(s.percent, 50);
    assert.equal(s.unit, "unit-a");
    assert.match(s.text, /requirements-analysis/);
    assert.match(s.text, /unit unit-a/);
    assert.match(formatStatusLine(s), /2\/4/);
    assert.ok(statusWidgetLines(s).length <= 3);
    assert.match(statusWidgetLines(s).join("\n"), /Unit: unit-a/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("empty workflow summary and host UI push safely", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-status-empty-"));
  try {
    const s = progressSummary(dir);
    assert.equal(s.hasWorkflow, false);
    assert.deepEqual(statusWidgetLines(s), []);
    const calls = [];
    const supported = { ui: { setStatus: (k, v) => calls.push([k, v]) } };
    assert.equal(pushStatusToHost(supported, s), true);
    assert.deepEqual(calls, [["aidlc", ""]]);
    assert.equal(pushStatusToHost({}, s), false);
    assert.equal(pushStatusToHost(null, s), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
