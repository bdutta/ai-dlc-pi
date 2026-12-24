import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { initProject } from "../extensions/adapters/bootstrap.ts";
import { deriveStateFromDisk, readAuditShards } from "../extensions/adapters/state.ts";
import { evaluateToolCallGuard } from "../extensions/adapters/guards.ts";
import { recordHumanTurn } from "../extensions/adapters/human-turn.ts";
import { validateApproval } from "../extensions/adapters/approval.ts";
import { createSessionAdapter } from "../extensions/adapters/session.ts";
import { createChildSessionDispatcher } from "../extensions/adapters/dispatcher.ts";
import { createReviewerDispatcher } from "../extensions/adapters/reviewer-dispatch.ts";
import { runSwarmBatches } from "../extensions/adapters/swarm.ts";
import { runDoctor } from "../extensions/adapters/doctor.ts";
import { progressSummary } from "../extensions/adapters/status.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE = `# AI-DLC State Tracking\n\n## Project Information\n- **Project**: E2E\n- **Project Type**: Greenfield\n- **Scope**: feature\n- **State Version**: 8\n\n## Runtime State\n- **Current Unit**: unit-a\n\n## Stage Progress\n### INCEPTION PHASE\n- [x] workspace-scaffold — EXECUTE\n- [-] requirements-analysis — EXECUTE\n- [ ] units-generation — EXECUTE\n### CONSTRUCTION PHASE\n- [-] code-generation — EXECUTE\n`;

test("end-to-end fidelity flow: bootstrap, compose/approval, guards, resume/compaction, delegation, swarm, doctor/status", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-e2e-"));
  try {
    initProject({ projectDir: dir, harness: "pig", intent: "demo-12345678" });
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    cpSync(join(ROOT, "core/memory"), join(paths.spaceRoot, "memory"), { recursive: true });
    writeFileSync(paths.stateFile, STATE);
    assert.equal(deriveStateFromDisk(dir, { intent: "demo-12345678" }).parsed.scope, "feature");

    // Guards: plan approval pending blocks write; approval backed by recorded human turn accepted.
    writeFileSync(paths.stateFile, STATE.replace("- [-] requirements-analysis — EXECUTE", "- [x] requirements-analysis — EXECUTE"));
    const guard = evaluateToolCallGuard({ toolName: "Write", toolInput: { file_path: "src/app.ts" }, cwd: dir }, { projectDir: dir });
    assert.equal(guard.block, true);
    writeFileSync(paths.stateFile, STATE);
    assert.ok(guard.evaluated.length >= 4);
    const rec = recordHumanTurn(dir, { sessionId: "s1", prompt: "Approve plan" });
    assert.equal(validateApproval(dir, { messageId: rec.messageId, words: "Approve plan" }).ok, true);
    assert.equal(validateApproval(dir, { messageId: "deadbeef" }).ok, false);

    // Fresh-session resume identical routing + compaction duplicate prevention.
    const env = { ...process.env, AIDLC_USAGE_TRACKING: "off" };
    const s1 = createSessionAdapter({ intent: "demo-12345678", env });
    const r1 = s1.routeForSession({ projectDir: dir, sessionId: "s1" });
    const s2 = createSessionAdapter({ intent: "demo-12345678", env });
    const r2 = s2.routeForSession({ projectDir: dir, sessionId: "s2" });
    assert.deepEqual(r1.directive, r2.directive);
    s2.onCompaction({ projectDir: dir, sessionId: "s2" });
    s2.onCompaction({ projectDir: dir, sessionId: "s2" });
    assert.equal(readAuditShards(dir, { intent: "demo-12345678" }).filter((r) => r.event === "SESSION_COMPACTED").length, 1);

    // Delegated child execution + reviewer isolation.
    let childOpts = null;
    const host = { async newSession(o) { childOpts = o; return { ok: true, observed: true }; } };
    const dispatcher = createChildSessionDispatcher({ host, projectDir: dir, sessionId: "s1", maxAttempts: 1 });
    const d = await dispatcher.dispatch({ stage: "requirements-analysis", agent: "aidlc-product-agent", mode: "subagent", directive: { mode: "subagent", lead_agent: "aidlc-product-agent" } });
    assert.equal(d.result.status, "completed");
    assert.match(childOpts.brief, /AI-DLC stage rules/);
    const rd = createReviewerDispatcher({ host, projectDir: dir, sessionId: "s1" });
    let reviewOpts = null;
    rd.dispatchReviewer({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design" });
    const rev = await rd.dispatchReviewer({ reviewer: "aidlc-architecture-reviewer-agent", unit: "unit-a", stage: "functional-design" });
    assert.equal(rev.parentObserved, true);
    assert.ok(!rev.toolAllowlist.includes("Write"));

    // Swarm dependency batches.
    const dag = "```yaml\nunits:\n  - name: a\n    kind: service\n    depends_on: []\n  - name: b\n    kind: service\n    depends_on: [a]\n```\n";
    const calls = [];
    const swarmDispatcher = { async dispatchOne(req) { calls.push(req.unit); return { status: "completed" }; } };
    const swarmRes = await runSwarmBatches({ projectDir: dir, sessionId: "s1", unitsDoc: dag, dispatcher: swarmDispatcher, maxParallel: 1, fallbackToSerial: true });
    assert.equal(swarmRes.ok, true);
    assert.deepEqual(calls, ["a", "b"]);

    // Doctor + status surfaces.
    const doc = runDoctor({ projectDir: dir, harness: "pig", trust: true });
    assert.equal(doc.checks.find((c) => c.id === "state-version").status, "ok");
    const sum = progressSummary(dir, { intent: "demo-12345678" });
    assert.equal(sum.hasWorkflow, true);
    assert.match(sum.text, /requirements-analysis/);
    assert.match(sum.text, /unit unit-a/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
