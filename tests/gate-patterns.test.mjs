import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { recordHumanTurn } from "../extensions/adapters/human-turn.ts";
import {
  classifyGatePattern, expectedGateChoices, validateGatePattern, gateTransitionForChoice,
} from "../extensions/adapters/gate-patterns.ts";

function directiveFor(pattern) {
  const choices = expectedGateChoices(pattern);
  return {
    kind: "run-stage",
    stage: pattern === "build-and-test-loop-back" ? "build-and-test" : pattern === "final-stage" ? "feedback-optimization" : pattern === "approve-and-add" ? "requirements-analysis" : "code-generation",
    gate: true,
    choices: choices.map((label) => ({ label })),
  };
}

test("all four gate patterns classify and expose expected choices", () => {
  assert.equal(classifyGatePattern({ stage: "code-generation" }), "two-option");
  assert.equal(classifyGatePattern({ stage: "requirements-analysis" }), "approve-and-add");
  assert.equal(classifyGatePattern({ stage: "feedback-optimization" }), "final-stage");
  assert.equal(classifyGatePattern({ stage: "build-and-test" }), "build-and-test-loop-back");
  assert.deepEqual(expectedGateChoices("two-option"), ["Approve", "Request Changes"]);
  assert.ok(expectedGateChoices("approve-and-add").includes("Approve and Add"));
  assert.deepEqual(expectedGateChoices("build-and-test-loop-back"), ["Pass", "Fix and Retry"]);
});

test("validateGatePattern accepts matching choices and preserves order", () => {
  for (const pattern of ["two-option", "approve-and-add", "final-stage", "build-and-test-loop-back"]) {
    const directive = directiveFor(pattern);
    const original = JSON.stringify(directive);
    const res = validateGatePattern({ directive, approval: { ok: true, messageId: "deadbeef" } });
    assert.equal(res.ok, true, `${pattern}: ${res.errors.join("; ")}`);
    assert.equal(res.pattern, pattern);
    assert.equal(JSON.stringify(directive), original, "directive choices/order must not be rewritten");
  }
});

test("gate patterns reject missing or fabricated approval", () => {
  const directive = directiveFor("two-option");
  const missing = validateGatePattern({ directive });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => /missing approval evidence/.test(e)));
  const fabricated = validateGatePattern({ directive, approval: { ok: false, code: "missing-message-id", reason: "not recorded" } });
  assert.equal(fabricated.ok, false);
  assert.ok(fabricated.errors.some((e) => /gate approval refused \(missing-message-id\)/.test(e)));
});

test("gate patterns validate through real recorded human turn approval", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-gate-patterns-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [?] code-generation — EXECUTE\n");
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve" });
    const directive = directiveFor("two-option");
    const ok = validateGatePattern({ directive, projectDir: dir, approvalRequest: { messageId: rec.messageId, words: "Approve" } });
    assert.equal(ok.ok, true, ok.errors.join("; "));
    const fake = validateGatePattern({ directive, projectDir: dir, approvalRequest: { messageId: "deadbeef" } });
    assert.equal(fake.ok, false);
    assert.ok(fake.errors.some((e) => /unknown-message/.test(e)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("choice transitions map approve/request-changes/loop-back semantics", () => {
  assert.equal(gateTransitionForChoice("two-option", "Approve"), "approved");
  assert.equal(gateTransitionForChoice("two-option", "Request Changes"), "rejected");
  assert.equal(gateTransitionForChoice("approve-and-add", "Approve and Add"), "approved");
  assert.equal(gateTransitionForChoice("build-and-test-loop-back", "Fix and Retry"), "loop-back");
  assert.equal(gateTransitionForChoice("build-and-test-loop-back", "Pass"), "approved");
});
