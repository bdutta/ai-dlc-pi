import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ensureWorkspaceTree, workspacePaths } from "./workspace.ts";

export const MANAGED_MARKERS = { gitignore: "gitignore", gitattributes: "gitattributes" } as const;

export function writeManagedBlock(existing: string, marker: string, lines: readonly string[]): string {
  const begin = `# AI-DLC:begin ${marker}`;
  const end = `# AI-DLC:end ${marker}`;
  const body = [begin, ...lines, end].join("\n");
  const text = existing ?? "";
  const start = text.indexOf(begin);
  const finish = text.indexOf(end);
  if (start >= 0 && finish > start) {
    const endLine = finish + end.length;
    const before = text.slice(0, start);
    const after = text.slice(endLine);
    return `${before}${body}${after}`;
  }
  if (text === "") return `${body}\n`;
  return `${text.replace(/\n*$/, "\n")}\n${body}\n`;
}

function mergeJsonDefaults(existingRaw: string | null, defaults: Record<string, unknown>): { text: string; changed: boolean } {
  let obj: Record<string, unknown> = {};
  if (existingRaw) { try { obj = JSON.parse(existingRaw); } catch { obj = {}; } }
  const merged = { ...defaults, ...obj };
  const text = JSON.stringify(merged, null, 2) + "\n";
  return { text, changed: text !== existingRaw };
}

export function initProject(opts: { projectDir: string; harness?: "pi" | "pig"; space?: string; intent?: string; dryRun?: boolean; force?: boolean }) {
  const projectDir = opts.projectDir;
  const harness = opts.harness ?? "pi";
  const harnessDir = harness === "pig" ? ".pig" : ".pi";
  const created: string[] = [], updated: string[] = [], skipped: string[] = [];
  const paths = opts.dryRun
    ? { ...workspacePaths(projectDir, { space: opts.space, intent: opts.intent }) }
    : ensureWorkspaceTree(projectDir, { space: opts.space, intent: opts.intent });
  if (opts.dryRun) {
    return { ok: true, projectDir, harness, dryRun: true, created: ["aidlc/", "aidlc/active-space", "aidlc.settings.json", ".gitignore", ".gitattributes"], updated: [], skipped: [] };
  }
  if (!existsSync(join(projectDir, "aidlc"))) created.push("aidlc/");
  mkdirSync(join(projectDir, "aidlc"), { recursive: true });

  const settingsPath = join(projectDir, "aidlc.settings.json");
  const defaults = { schemaVersion: 1, harness, scope: "feature", depth: "standard", testStrategy: "standard" };
  const existingSettings = existsSync(settingsPath) ? readFileSync(settingsPath, "utf8") : null;
  const merged = mergeJsonDefaults(existingSettings, defaults);
  if (!existingSettings) { writeFileSync(settingsPath, merged.text); created.push("aidlc.settings.json"); }
  else if (merged.changed) { writeFileSync(settingsPath, merged.text); updated.push("aidlc.settings.json"); }
  else skipped.push("aidlc.settings.json");

  const gitignorePath = join(projectDir, ".gitignore");
  const giExisting = existsSync(gitignorePath) ? readFileSync(gitignorePath, "utf8") : "";
  const giNext = writeManagedBlock(giExisting, MANAGED_MARKERS.gitignore, ["aidlc/active-space", "aidlc/spaces/*/intents/active-intent", "aidlc/.aidlc-engine/"]);
  if (giNext !== giExisting) { writeFileSync(gitignorePath, giNext); (giExisting ? updated : created).push(".gitignore"); } else skipped.push(".gitignore");

  const gaPath = join(projectDir, ".gitattributes");
  const gaExisting = existsSync(gaPath) ? readFileSync(gaPath, "utf8") : "";
  const template = existsSync(join(process.cwd(), "core/templates/dot-gitattributes"))
    ? readFileSync(join(process.cwd(), "core/templates/dot-gitattributes"), "utf8")
    : "aidlc/spaces/*/intents/** linguist-generated";
  const gaNext = writeManagedBlock(gaExisting, MANAGED_MARKERS.gitattributes, template.trim().split("\n"));
  if (gaNext !== gaExisting) { writeFileSync(gaPath, gaNext); (gaExisting ? updated : created).push(".gitattributes"); } else skipped.push(".gitattributes");

  const harnessPath = join(projectDir, harnessDir);
  if (!existsSync(harnessPath)) { mkdirSync(harnessPath, { recursive: true }); created.push(`${harnessDir}/`); } else skipped.push(`${harnessDir}/`);
  const metadataPath = join(harnessPath, "aidlc.json");
  if (!existsSync(metadataPath)) { writeFileSync(metadataPath, JSON.stringify({ harness, harnessDir, invoke: "/aidlc", initialized: true }, null, 2) + "\n"); created.push(`${harnessDir}/aidlc.json`); } else skipped.push(`${harnessDir}/aidlc.json`);

  if (paths.stateFile && !existsSync(paths.stateFile)) {
    writeFileSync(paths.stateFile, "# AI-DLC State Tracking\n\n## Project Information\n- **Project**: [new project]\n- **Scope**: feature\n- **State Version**: 8\n\n## Stage Progress\n");
    created.push("aidlc-state.md");
  } else if (paths.stateFile) skipped.push("aidlc-state.md");

  return { ok: true, projectDir, harness, created, updated, skipped };
}
