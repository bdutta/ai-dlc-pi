import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { worktreePathFor, assertWorktreeSafety, createUnitWorktree, removeUnitWorktree, stagedLandingClashCheck, pipelineWorktreePlan } from "../extensions/adapters/worktrees.ts";

function initRepo() {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-wt-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  spawnSync("git", ["config", "user.email", "t@example.com"], { cwd: dir });
  spawnSync("git", ["config", "user.name", "Test"], { cwd: dir });
  writeFileSync(join(dir, "README.md"), "hi\n");
  spawnSync("git", ["add", "."], { cwd: dir });
  spawnSync("git", ["commit", "-qm", "init"], { cwd: dir });
  return dir;
}

test("worktree safety rejects outside root, .git, symlinks and creates/removes real worktree", () => {
  const repo = initRepo();
  try {
    assert.throws(() => assertWorktreeSafety({ repoRoot: repo, targetPath: join(repo, "..", "outside") }), /escapes allowed root/);
    assert.throws(() => assertWorktreeSafety({ repoRoot: repo, targetPath: join(repo, ".git/x") }), /inside \.git/);
    mkdirSync(join(repo, "real"), { recursive: true });
    symlinkSync(join(repo, "real"), join(repo, "link"));
    assert.throws(() => assertWorktreeSafety({ repoRoot: repo, targetPath: join(repo, "link", "wt") }), /symlinked ancestor/);
    const target = join(repo, "worktrees", "unit-a");
    const created = createUnitWorktree({ repoRoot: repo, targetPath: target, branchName: "aidlc/unit-a" });
    assert.equal(created.ok, true, created.error);
    assert.ok(existsSync(join(target, "README.md")));
    const removed = removeUnitWorktree({ repoRoot: repo, targetPath: target });
    assert.equal(removed.ok, true);
    assert.equal(existsSync(target), false);
    assert.equal(createUnitWorktree({ repoRoot: repo, targetPath: target, branchName: "../bad" }).ok, false);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test("worktree paths, clash check and multi-repo pipeline plan", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-wt-plan-"));
  try {
    const path = worktreePathFor({ projectDir: dir, intentId8: "abcd1234", unit: "ui" });
    assert.match(path, /aidlc\/worktrees\/abcd1234-ui$/);
    const clash = stagedLandingClashCheck(dir, ["a", "b"]);
    assert.equal(clash.ok, true);
    assert.ok(Array.isArray(clash.clashes));
    const plan = pipelineWorktreePlan({ repos: ["web", "mobile"], units: ["auth", "ui"], intentId8: "abcd1234", rootDir: dir });
    assert.equal(plan.length, 4);
    assert.ok(plan.some((p) => p.repo === "mobile" && p.unit === "ui" && p.branch === "aidlc/abcd1234/ui"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
