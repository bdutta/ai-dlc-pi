import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { recordHumanTurn } from "../extensions/adapters/human-turn.ts";
import { proposePlan, formatComposerAsk, confirmComposerProposal, applyConfirmedProposal } from "../extensions/adapters/composer.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-composer-"));
  const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
  writeFileSync(paths.stateFile, "# State\n\n## Stage Progress\n- [?] requirements-analysis — EXECUTE\n");
  return dir;
}

test("proposePlan classifies scopes/depth/test strategy/project type", () => {
  assert.equal(proposePlan({ request: "fix the crash" }).proposal.scope, "bugfix");
  assert.equal(proposePlan({ request: "fix the crash" }).proposal.depth, "minimal");
  assert.equal(proposePlan({ request: "build an enterprise compliance system" }).proposal.scope, "enterprise");
  assert.equal(proposePlan({ request: "build an enterprise compliance system" }).proposal.depth, "comprehensive");
  assert.equal(proposePlan({ request: "make a poc prototype" }).proposal.scope, "poc");
  assert.equal(proposePlan({ request: "add feature" }).proposal.scope, "feature");
  assert.equal(proposePlan({ request: "add feature", projectDir: "/nonexistent" }).proposal.projectType, "greenfield");
  const withPkg = mkdtempSync(join(tmpdir(), "aidlc-composer-pkg-"));
  try { writeFileSync(join(withPkg, "package.json"), "{}"); assert.equal(proposePlan({ request: "add", projectDir: withPkg }).proposal.projectType, "brownfield"); }
  finally { rmSync(withPkg, { recursive: true, force: true }); }
});

test("formatComposerAsk offers approve/request changes and approval is required to apply", () => {
  const dir = setup();
  try {
    const proposal = proposePlan({ request: "add feature" }).proposal;
    const ask = formatComposerAsk(proposal);
    assert.deepEqual(ask.question.options, ["Approve proposal", "Request Changes"]);
    assert.equal(ask.rendered.ok, true);
    assert.equal(confirmComposerProposal({ projectDir: dir, proposal }).ok, false);
    assert.equal(confirmComposerProposal({ projectDir: dir, proposal, messageId: "deadbeef" }).code, "unknown-message");
    assert.equal(applyConfirmedProposal({ projectDir: dir, proposal }).ok, false);
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve proposal" });
    assert.equal(confirmComposerProposal({ projectDir: dir, proposal, messageId: rec.messageId, words: "Approve proposal" }).ok, true);
    const applied = applyConfirmedProposal({ projectDir: dir, proposal, messageId: rec.messageId, words: "Approve proposal" });
    assert.equal(applied.ok, true);
    const settings = JSON.parse(readFileSync(join(dir, "aidlc.settings.json"), "utf8"));
    assert.equal(settings.scope, "feature");
    assert.equal(settings.depth, "standard");
    assert.equal(applyConfirmedProposal({ projectDir: dir, proposal, messageId: rec.messageId, words: "Wrong words" }).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
