import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DEFAULT_SPACE = "default";

export interface WorkspacePathOptions {
  space?: string;
  intent?: string;
}

export interface WorkspacePaths {
  aidlc: string;
  activeSpacePointer: string;
  spacesDir: string;
  spaceRoot: string;
  intentsDir: string;
  activeIntentPointer: string;
  intentRoot: string | null;
  stateFile: string | null;
  auditDir: string | null;
  engineDir: string;
}

export function workspaceRoot(projectDir: string): string {
  return join(projectDir, "aidlc");
}

function readCursor(path: string): string | null {
  try {
    const value = readFileSync(path, "utf8").trim();
    return value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export function readActiveSpace(projectDir: string): string | null {
  return readCursor(join(workspaceRoot(projectDir), "active-space"));
}

export function readActiveIntent(projectDir: string, space = readActiveSpace(projectDir) ?? DEFAULT_SPACE): string | null {
  return readCursor(join(workspaceRoot(projectDir), "spaces", space, "intents", "active-intent"));
}

export function workspacePaths(projectDir: string, opts: WorkspacePathOptions = {}): WorkspacePaths {
  const aidlc = workspaceRoot(projectDir);
  const space = opts.space ?? readActiveSpace(projectDir) ?? DEFAULT_SPACE;
  const spaceRoot = join(aidlc, "spaces", space);
  const intentsDir = join(spaceRoot, "intents");
  const intent = opts.intent ?? readActiveIntent(projectDir, space) ?? undefined;
  const intentRoot = intent ? join(intentsDir, intent) : null;
  return {
    aidlc,
    activeSpacePointer: join(aidlc, "active-space"),
    spacesDir: join(aidlc, "spaces"),
    spaceRoot,
    intentsDir,
    activeIntentPointer: join(intentsDir, "active-intent"),
    intentRoot,
    stateFile: intentRoot ? join(intentRoot, "aidlc-state.md") : null,
    auditDir: intentRoot ? join(intentRoot, "audit") : null,
    engineDir: join(aidlc, ".aidlc-engine"),
  };
}

function writeCursorIfAbsent(path: string, value: string): void {
  if (existsSync(path)) return;
  mkdirSync(join(path, ".."), { recursive: true });
  try {
    writeFileSync(path, `${value}\n`, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

export function ensureWorkspaceTree(projectDir: string, opts: WorkspacePathOptions = {}): WorkspacePaths {
  const space = opts.space ?? readActiveSpace(projectDir) ?? DEFAULT_SPACE;
  const aidlc = workspaceRoot(projectDir);
  const spaceRoot = join(aidlc, "spaces", space);
  const intentsDir = join(spaceRoot, "intents");
  mkdirSync(intentsDir, { recursive: true });
  writeCursorIfAbsent(join(aidlc, "active-space"), space);
  if (opts.intent) {
    const intentRoot = join(intentsDir, opts.intent);
    mkdirSync(join(intentRoot, "audit"), { recursive: true });
    writeCursorIfAbsent(join(intentsDir, "active-intent"), opts.intent);
  }
  const engineDir = join(aidlc, ".aidlc-engine");
  mkdirSync(engineDir, { recursive: true });
  writeCursorIfAbsent(join(engineDir, ".gitignore"), "*");
  return workspacePaths(projectDir, { ...opts, space });
}

export function resolveRecordRoot(projectDir: string, opts: WorkspacePathOptions = {}): string | null {
  const paths = workspacePaths(projectDir, opts);
  if (!paths.intentRoot) return null;
  return existsSync(paths.intentRoot) ? paths.intentRoot : null;
}
