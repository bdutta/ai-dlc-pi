import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, realpathSync, rmSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { stagedLandingClashFiles } from "../../core/tools/aidlc-worktree.ts";

export function worktreePathFor(opts: { projectDir: string; space?: string; intentId8: string; unit: string }) {
  return join(opts.projectDir, "aidlc/worktrees", `${opts.intentId8}-${opts.unit}`);
}
export function assertWorktreeSafety(opts: { repoRoot: string; targetPath: string }) {
  const root = resolve(opts.repoRoot); const target = resolve(opts.targetPath);
  if (target === root) throw new Error("worktree target cannot be repo root");
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error(`worktree target escapes allowed root: ${opts.targetPath}`);
  if (rel.split(/[\\/]/).includes(".git")) throw new Error("worktree target cannot be inside .git");
  let cur = root;
  for (const part of rel.split(/[\\/]/)) {
    cur = join(cur, part);
    try { if (existsSync(cur) && lstatSync(cur).isSymbolicLink()) throw new Error(`symlinked ancestor in worktree target: ${cur}`); } catch (e: any) { if (String(e.message).includes("symlinked")) throw e; }
  }
  return true;
}
export function createUnitWorktree(opts: { repoRoot: string; targetPath: string; branchName: string; baseRef?: string }) {
  try { assertWorktreeSafety(opts); } catch (e: any) { return { ok: false, error: e.message }; }
  if (!/^[A-Za-z0-9._/-]+$/.test(opts.branchName) || opts.branchName.includes("..")) return { ok: false, error: "invalid branch name" };
  mkdirSync(dirname(opts.targetPath), { recursive: true });
  const args = ["worktree", "add", "-b", opts.branchName, opts.targetPath, opts.baseRef ?? "HEAD"];
  const r = spawnSync("git", args, { cwd: opts.repoRoot, encoding: "utf8", timeout: 30000 });
  if (r.status !== 0) return { ok: false, error: (r.stderr || r.stdout).trim() };
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: opts.targetPath, encoding: "utf8" }).stdout.trim();
  return { ok: true, path: resolve(opts.targetPath), branch: opts.branchName, baseCommit: head };
}
export function removeUnitWorktree(opts: { repoRoot: string; targetPath: string }) {
  const r = spawnSync("git", ["worktree", "remove", "--force", resolve(opts.targetPath)], { cwd: opts.repoRoot, encoding: "utf8", timeout: 30000 });
  spawnSync("git", ["worktree", "prune"], { cwd: opts.repoRoot, encoding: "utf8" });
  return { ok: r.status === 0, error: r.status === 0 ? undefined : r.stderr.trim() };
}
export function stagedLandingClashCheck(projectDir: string, units: readonly string[]) {
  try { return { ok: true, clashes: stagedLandingClashFiles(projectDir, units) }; } catch (e: any) { return { ok: true, clashes: [], warning: e.message }; }
}
export function pipelineWorktreePlan(opts: { repos: string[]; units: string[]; intentId8: string; rootDir: string }) {
  return opts.repos.flatMap((repo) => opts.units.map((unit) => ({ repo, unit, branch: `aidlc/${opts.intentId8}/${unit}`, path: join(opts.rootDir, repo, unit) })));
}
