import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import {
  claimRefs, planRefs, resolveHomeLocation, claimsOnBranchesFor, unitLikelyReposFor,
  createClaimReceipt, releaseClaim, listClaims, homeClaimGuidance, multiRepoPipelinePlan,
} from "../extensions/adapters/team.ts";

const DEP_DOC = "```yaml\nunits:\n  - name: auth\n    kind: service\n    depends_on: []\n    repos: [web]\n  - name: ui\n    kind: ui\n    depends_on: [auth]\n    repos: [web, mobile]\n```\n";

test("claim/plan refs and home/claims fields follow core naming", () => {
  const refs = claimRefs("abcd1234", "auth");
  assert.match(refs.branch, /^refs\/heads\/claim\//);
  assert.match(refs.record, /aidlc\/claims\//);
  assert.match(planRefs("abcd1234").record, /aidlc\/plans\/abcd1234/);
  assert.equal(resolveHomeLocation("# S\n- **Home Location**: /tmp/home\n"), "/tmp/home");
  assert.equal(typeof claimsOnBranchesFor("# S\n"), "boolean");
  const repos = unitLikelyReposFor(DEP_DOC);
  assert.ok(repos.some(([unit, list]) => unit === "ui" && list.includes("mobile")));
});

test("claim receipt create/list/conflict/release lifecycle", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-team-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    assert.equal(createClaimReceipt({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "alice" }).ok, true);
    assert.equal(createClaimReceipt({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "bob" }).ok, false);
    assert.equal(createClaimReceipt({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "alice" }).ok, true);
    assert.equal(listClaims(dir).length, 1);
    assert.equal(releaseClaim({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "bob" }).ok, false);
    assert.equal(releaseClaim({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "alice", reason: "done" }).ok, true);
    assert.equal(listClaims(dir)[0].released, true);
    assert.equal(createClaimReceipt({ projectDir: dir, intentId8: "abcd1234", unit: "auth", owner: "bob" }).ok, true);
    const guidance = homeClaimGuidance(dir, paths.stateFile ? "# S\n- **Claims On Branches**: yes\n" : "");
    assert.equal(typeof guidance.onBranches, "boolean");
    assert.match(guidance.guidance, /Home claims live/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("multiRepoPipelinePlan validates repos and duplicate links", () => {
  const ok = multiRepoPipelinePlan({ records: [{ link: "reverse", repo: "web" }, { link: "build", repo: "mobile" }], repos: ["web", "mobile"] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.plan.map((p) => p.order), [1, 2]);
  const bad = multiRepoPipelinePlan({ records: [{ link: "a", repo: "ghost" }, { link: "a", repo: "web" }], repos: ["web"] });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /unknown repo/.test(e)));
  assert.ok(bad.errors.some((e) => /duplicate pipeline link/.test(e)));
});
