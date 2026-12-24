import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { writeFileAtomic } from "../../core/tools/aidlc-locks.ts";
import { artifactFilename } from "../../core/tools/aidlc-artifact-vocabulary.ts";
import { parseH2Headings } from "../../core/tools/aidlc-sensor-required-sections.ts";
import { getStage } from "./definitions.ts";
import { resolveRecordRoot, workspacePaths } from "./workspace.ts";

export interface ArtifactLocationOptions {
  space?: string;
  intent?: string;
}

export interface StageDirOptions extends ArtifactLocationOptions {
  unit?: string;
}

function requireRecordRoot(projectDir: string, opts: ArtifactLocationOptions): string {
  const root = resolveRecordRoot(projectDir, opts);
  if (!root) {
    const paths = workspacePaths(projectDir, opts);
    throw new Error(`No active intent record under ${paths.intentsDir}; create/select an intent first`);
  }
  return root;
}

export function artifactStageDir(projectDir: string, opts: StageDirOptions & { phase?: string; stage: string }): string {
  const root = requireRecordRoot(projectDir, opts);
  const phase = opts.phase ?? getStage(opts.stage)?.phase;
  if (!phase) throw new Error(`Unknown stage: ${opts.stage}`);
  if (phase === "construction" && opts.unit) return join(root, "construction", opts.unit, opts.stage);
  return join(root, phase, opts.stage);
}

function safeTarget(projectDir: string, relPath: string, opts: ArtifactLocationOptions): { root: string; abs: string; rel: string } {
  if (isAbsolute(relPath)) throw new Error(`Artifact path must be relative: ${relPath}`);
  const root = resolveRecordRoot(projectDir, opts);
  if (!root) throw new Error("No active intent record selected");
  const abs = resolve(root, relPath);
  const rel = relative(resolve(root), abs);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel) || rel.split(sep).includes("..")) {
    throw new Error(`Artifact path escapes record root: ${relPath}`);
  }
  return { root, abs, rel };
}

export function writeArtifact(projectDir: string, relPath: string, content: string, opts: ArtifactLocationOptions = {}): string {
  const target = safeTarget(projectDir, relPath, opts);
  mkdirSync(dirname(target.abs), { recursive: true });
  writeFileAtomic(target.abs, content);
  return target.abs;
}

export function readArtifact(projectDir: string, relPath: string, opts: ArtifactLocationOptions = {}): string {
  const target = safeTarget(projectDir, relPath, opts);
  return readFileSync(target.abs, "utf8");
}

export function listArtifacts(projectDir: string, opts: ArtifactLocationOptions = {}): string[] {
  const root = requireRecordRoot(projectDir, opts);
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const st = statSync(abs);
      if (st.isDirectory()) {
        if (name === "audit" || name === ".aidlc-engine") continue;
        walk(abs);
      } else {
        out.push(relative(root, abs).split(sep).join("/"));
      }
    }
  };
  walk(root);
  return out.sort();
}

export function validateRequiredSections(content: string, requiredHeadings: readonly string[]): { ok: boolean; missing: string[]; headings: string[] } {
  const headings = parseH2Headings(content);
  const have = new Set(headings.map((h) => h.trim()));
  const missing = requiredHeadings
    .map((h) => h.startsWith("## ") ? h.trim() : `## ${h.trim()}`)
    .filter((h) => !have.has(h));
  return { ok: missing.length === 0, missing, headings };
}

export function validateArtifact(
  projectDir: string,
  relPath: string,
  opts: ArtifactLocationOptions & { requiredHeadings?: readonly string[] } = {},
): { ok: boolean; exists: boolean; missing: string[]; headings: string[]; path: string } {
  const target = safeTarget(projectDir, relPath, opts);
  const exists = existsSync(target.abs);
  if (!exists) return { ok: false, exists: false, missing: [...(opts.requiredHeadings ?? [])], headings: [], path: target.abs };
  const content = readFileSync(target.abs, "utf8");
  const check = validateRequiredSections(content, opts.requiredHeadings ?? []);
  return { ok: check.ok, exists: true, missing: check.missing, headings: check.headings, path: target.abs };
}

export function requiredArtifactsForStage(stageSlug: string): Array<{ name: string; filename: string }> {
  const stage = getStage(stageSlug);
  if (!stage) throw new Error(`Unknown stage: ${stageSlug}`);
  return ((stage.produces as string[] | undefined) ?? []).map((name) => ({ name, filename: artifactFilename(name) }));
}

export function stageArtifactPath(projectDir: string, stageSlug: string, artifactName: string, opts: StageDirOptions = {}): string {
  const dir = artifactStageDir(projectDir, { ...opts, stage: stageSlug });
  return join(dir, artifactFilename(artifactName));
}
