// Minimal enumerated Bun -> Node compatibility shim for the vendored AI-DLC
// core/ snapshot. Importing this module installs a global `Bun` namespace when
// running under Node without Bun. Only the APIs catalogued in
// core-compat-manifest.json are implemented.

import { spawn as nodeSpawn, spawnSync as nodeSpawnSync } from "node:child_process";
import { accessSync, constants as fsConstants, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { markdown } from "./markdown.ts";

export type Pointer = number | bigint | null;

// --- time ------------------------------------------------------------------

export function sleepSync(ms: number): void {
  const delay = Math.max(0, Number(ms) || 0);
  if (delay <= 0) return;
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, delay);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, Math.max(0, Number(ms) || 0)));
}

// --- child processes -------------------------------------------------------

const STDIO_MAP = { pipe: "pipe", ignore: "ignore", inherit: "inherit" } as const;

function normalizeStdio(value: unknown): "pipe" | "ignore" | "inherit" {
  if (value === "inherit" || value === "ignore" || value === "pipe") return STDIO_MAP[value];
  if (value === undefined || value === null) return "pipe";
  return "pipe";
}

function normalizeCommand(cmd: unknown): string[] {
  if (Array.isArray(cmd)) return cmd.map((part) => String(part));
  if (typeof cmd === "string") {
    const tokens: string[] = [];
    const re = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|(\S+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(cmd))) tokens.push((m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1"));
    return tokens;
  }
  return [];
}

function normalizeEnv(env: unknown): Record<string, string> | undefined {
  if (!env || typeof env !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env as Record<string, unknown>)) {
    if (value !== undefined && value !== null) out[key] = String(value);
  }
  return out;
}

function inputBytes(value: unknown): string | Uint8Array | undefined {
  if (value === undefined || value === null) return undefined;
  if (value === "inherit" || value === "pipe" || value === "ignore") return undefined;
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return String(value);
}

export interface BunSpawnSyncOptions {
  cmd?: unknown;
  cwd?: string;
  env?: Record<string, string | undefined>;
  stdin?: unknown;
  stdout?: unknown;
  stderr?: unknown;
  timeout?: number;
  [key: string]: unknown;
}

function spawnSyncImpl(cmdOrOptions: unknown, maybeOptions?: BunSpawnSyncOptions) {
  let options: BunSpawnSyncOptions = {};
  let cmd: unknown;
  if (Array.isArray(cmdOrOptions)) {
    cmd = cmdOrOptions;
    options = maybeOptions ?? {};
  } else if (typeof cmdOrOptions === "string") {
    cmd = [cmdOrOptions];
    options = maybeOptions ?? {};
  } else if (cmdOrOptions && typeof cmdOrOptions === "object") {
    options = cmdOrOptions as BunSpawnSyncOptions;
    cmd = options.cmd;
  }
  const argv = normalizeCommand(cmd);
  if (argv.length === 0) {
    return { exitCode: 1, success: false, stdout: Buffer.alloc(0), stderr: Buffer.from("empty command\n"), pid: 0 };
  }
  const stdinOpt = options.stdin;
  const input = inputBytes(stdinOpt);
  const stdio: Array<"pipe" | "ignore" | "inherit"> = [
    input !== undefined ? "pipe" : normalizeStdio(stdinOpt),
    normalizeStdio(options.stdout),
    normalizeStdio(options.stderr),
  ];
  const result = nodeSpawnSync(argv[0], argv.slice(1), {
    cwd: options.cwd,
    env: normalizeEnv(options.env) ?? (process.env as Record<string, string>),
    input,
    stdio,
    timeout: typeof options.timeout === "number" ? options.timeout : undefined,
    maxBuffer: 64 * 1024 * 1024,
    encoding: "buffer",
  });
  const stdout = result.stdout ? Buffer.from(result.stdout) : Buffer.alloc(0);
  const stderr = result.stderr ? Buffer.from(result.stderr) : Buffer.alloc(0);
  const exitCode = result.status ?? (result.error ? 1 : 0);
  return {
    exitCode,
    success: exitCode === 0 && !result.error,
    stdout,
    stderr: result.error && stderr.length === 0 ? Buffer.from(String(result.error.message ?? result.error)) : stderr,
    pid: result.pid ?? 0,
  };
}

function spawnImpl(cmdOrOptions: unknown, maybeOptions?: BunSpawnSyncOptions) {
  const argv = normalizeCommand(Array.isArray(cmdOrOptions) || typeof cmdOrOptions === "string"
    ? cmdOrOptions
    : (cmdOrOptions as BunSpawnSyncOptions | undefined)?.cmd);
  const options = (Array.isArray(cmdOrOptions) || typeof cmdOrOptions === "string"
    ? maybeOptions
    : (cmdOrOptions as BunSpawnSyncOptions | undefined)) ?? {};
  const stdio: Array<"pipe" | "ignore" | "inherit"> = [
    normalizeStdio(options.stdin),
    normalizeStdio(options.stdout),
    normalizeStdio(options.stderr),
  ];
  const child = nodeSpawn(argv[0], argv.slice(1), {
    cwd: options.cwd,
    env: normalizeEnv(options.env) ?? (process.env as Record<string, string>),
    stdio,
  });
  const exited = new Promise<number>((resolvePromise) => {
    child.on("close", (code) => resolvePromise(code ?? 1));
    child.on("error", () => resolvePromise(1));
  });
  return Object.assign(child, { exited });
}

// --- stdin / file ----------------------------------------------------------

let stdinPromise: Promise<string> | null = null;

function readStdinText(): Promise<string> {
  if (stdinPromise) return stdinPromise;
  stdinPromise = (async () => {
    if (process.stdin.isTTY) return "";
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf8");
  })();
  return stdinPromise;
}

function fileImpl(path: string | URL) {
  const target = path instanceof URL ? fileURLToPath(path) : String(path);
  return {
    async text(): Promise<string> { return readFile(target, "utf8"); },
    async json(): Promise<unknown> { return JSON.parse(await readFile(target, "utf8")); },
    async arrayBuffer(): Promise<ArrayBuffer> {
      const buf = await readFile(target);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    },
    exists(): boolean { return existsSync(target); },
    size(): number { return existsSync(target) ? statSync(target).size : 0; },
  };
}

// --- JSONC -----------------------------------------------------------------

function stripJsonc(text: string): string {
  let out = "";
  let i = 0;
  let inString = false;
  let quote = "";
  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\") {
        if (i + 1 < text.length) { out += text[i + 1]; i += 2; continue; }
      } else if (ch === quote) {
        inString = false;
      }
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      i += 2;
      while (i < text.length && text[i] !== "\n" && text[i] !== "\r") i++;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  // Remove trailing commas before } or ] outside strings.
  let result = "";
  inString = false;
  quote = "";
  for (let idx = 0; idx < out.length; idx++) {
    const ch = out[idx];
    if (inString) {
      result += ch;
      if (ch === "\\") { if (idx + 1 < out.length) { result += out[idx + 1]; idx++; } }
      else if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; quote = ch; result += ch; continue; }
    if (ch === ",") {
      let j = idx + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === "}" || out[j] === "]") continue;
    }
    result += ch;
  }
  return result;
}

const JSONC = {
  parse(text: string): unknown {
    return JSON.parse(stripJsonc(String(text)).replace(/^\uFEFF/, ""));
  },
};

// --- TOML ------------------------------------------------------------------

function stripTomlComment(line: string): string {
  let inBasic = false;
  let inLiteral = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inBasic) {
      if (ch === "\\") { i++; continue; }
      if (ch === '"') inBasic = false;
    } else if (inLiteral) {
      if (ch === "'") inLiteral = false;
    } else if (ch === '"') inBasic = true;
    else if (ch === "'") inLiteral = true;
    else if (ch === "#") return line.slice(0, i);
  }
  return line;
}

function parseTomlValue(raw: string): unknown {
  const value = raw.trim();
  if (value === "") return "";
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^[+-]?\d[\d_]*$/.test(value)) return Number(value.replaceAll("_", ""));
  if (/^[+-]?\d[\d_]*\.\d[\d_]*([eE][+-]?\d+)?$/.test(value)) return Number(value.replaceAll("_", ""));
  if (/^0x[0-9a-fA-F_]+$/.test(value)) return Number(value.replaceAll("_", ""));
  if (/^0o[0-7_]+$/.test(value)) return parseInt(value.replaceAll("_", "").slice(2), 8);
  if (/^0b[01_]+$/.test(value)) return parseInt(value.replaceAll("_", "").slice(2), 2);
  if (value.startsWith('"') && value.endsWith('"')) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    const items: string[] = [];
    let current = "";
    let depth = 0;
    let inString = false;
    let quote = "";
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (inString) {
        current += ch;
        if (ch === "\\" && i + 1 < inner.length) { current += inner[++i]; continue; }
        if (ch === quote) inString = false;
        continue;
      }
      if (ch === '"' || ch === "'") { inString = true; quote = ch; current += ch; continue; }
      if (ch === "[") depth++;
      if (ch === "]") depth--;
      if (ch === "," && depth === 0) { items.push(current); current = ""; continue; }
      current += ch;
    }
    if (current.trim()) items.push(current);
    return items.map((item) => parseTomlValue(item));
  }
  if (value.startsWith("{") && value.endsWith("}")) {
    const inner = value.slice(1, -1).trim();
    const obj: Record<string, unknown> = {};
    if (!inner) return obj;
    for (const part of inner.split(",")) {
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      const key = part.slice(0, eq).trim().replace(/^["']|["']$/g, "");
      obj[key] = parseTomlValue(part.slice(eq + 1));
    }
    return obj;
  }
  return value;
}

function setTomlPath(root: Record<string, unknown>, path: string[], value: unknown): void {
  let cur: Record<string, unknown> = root;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (!cur[key] || typeof cur[key] !== "object" || Array.isArray(cur[key])) cur[key] = {};
    cur = cur[key] as Record<string, unknown>;
  }
  cur[path[path.length - 1]] = value;
}

function tomlPathParts(header: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inString = false;
  let quote = "";
  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (inString) {
      current += ch;
      if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; quote = ch; current += ch; continue; }
    if (ch === ".") { parts.push(current.trim().replace(/^["']|["']$/g, "")); current = ""; continue; }
    current += ch;
  }
  parts.push(current.trim().replace(/^["']|["']$/g, ""));
  return parts.filter(Boolean);
}

const TOML = {
  parse(text: string): Record<string, unknown> {
    const root: Record<string, unknown> = {};
    let current: Record<string, unknown> = root;
    const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
    let i = 0;
    while (i < lines.length) {
      let line = stripTomlComment(lines[i]).trim();
      i++;
      if (!line) continue;
      if (line.startsWith("[[") && line.endsWith("]]")) {
        const parts = tomlPathParts(line.slice(2, -2));
        const key = parts[parts.length - 1];
        let holder: Record<string, unknown> = root;
        for (const p of parts.slice(0, -1)) {
          if (!holder[p] || typeof holder[p] !== "object") holder[p] = {};
          holder = holder[p] as Record<string, unknown>;
        }
        if (!Array.isArray(holder[key])) holder[key] = [];
        const next: Record<string, unknown> = {};
        (holder[key] as unknown[]).push(next);
        current = next;
        continue;
      }
      if (line.startsWith("[") && line.endsWith("]")) {
        const parts = tomlPathParts(line.slice(1, -1));
        let holder: Record<string, unknown> = root;
        for (const p of parts) {
          if (!holder[p] || typeof holder[p] !== "object" || Array.isArray(holder[p])) holder[p] = {};
          holder = holder[p] as Record<string, unknown>;
        }
        current = holder;
        continue;
      }
      // Support multiline arrays: keep reading while brackets are unbalanced.
      const balance = (s: string): number => {
        let d = 0;
        let inS = false;
        let q = "";
        for (let j = 0; j < s.length; j++) {
          const c = s[j];
          if (inS) { if (c === "\\") j++; else if (c === q) inS = false; continue; }
          if (c === '"' || c === "'") { inS = true; q = c; continue; }
          if (c === "[") d++;
          if (c === "]") d--;
        }
        return d;
      };
      while (balance(line) > 0 && i < lines.length) {
        line += "\n" + stripTomlComment(lines[i]).trim();
        i++;
      }
      const eq = findTopLevelEquals(line);
      if (eq < 0) continue;
      const keyRaw = line.slice(0, eq).trim();
      const valueRaw = line.slice(eq + 1).trim();
      setTomlPath(current, tomlPathParts(keyRaw), parseTomlValue(valueRaw));
    }
    return root;
  },
};

function findTopLevelEquals(line: string): number {
  let inString = false;
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inString) {
      if (ch === "\\") { i++; continue; }
      if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; quote = ch; continue; }
    if (ch === "=") return i;
  }
  return -1;
}

// --- YAML ------------------------------------------------------------------

function parseYamlScalar(raw: string): unknown {
  const v = raw.trim();
  if (v === "" || v === "~" || v === "null") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^[+-]?\d+$/.test(v)) return Number(v);
  if (/^[+-]?\d*\.\d+$/.test(v)) return Number(v);
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  return v;
}

const YAML = {
  parse(text: string): unknown {
    const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
    const root: Record<string, unknown> = {};
    let currentObj: Record<string, unknown> = root;
    let currentArray: unknown[] | null = null;
    let currentKey: string | null = null;
    let pendingListParent: Record<string, unknown> | null = null;
    let pendingListKey: string | null = null;
    for (const rawLine of lines) {
      if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
      const indent = rawLine.match(/^ */)?.[0].length ?? 0;
      const trimmed = rawLine.trim();
      if (trimmed.startsWith("- ")) {
        if (currentArray) currentArray.push(parseYamlScalar(trimmed.slice(2)));
        else if (pendingListParent && pendingListKey) {
          currentArray = [parseYamlScalar(trimmed.slice(2))];
          pendingListParent[pendingListKey] = currentArray;
        }
        continue;
      }
      const colon = trimmed.indexOf(":");
      if (colon < 0) continue;
      const key = trimmed.slice(0, colon).trim();
      const rest = trimmed.slice(colon + 1).trim();
      if (indent === 0) {
        currentObj = root;
        currentArray = null;
      }
      if (rest === "") {
        const child: Record<string, unknown> = {};
        currentObj[key] = child;
        pendingListParent = currentObj;
        pendingListKey = key;
        currentObj = child;
        currentKey = key;
        currentArray = null;
      } else {
        currentObj[key] = parseYamlScalar(rest);
        currentArray = null;
        currentKey = key;
        pendingListParent = null;
        pendingListKey = null;
      }
    }
    return root;
  },
};

// --- semver ----------------------------------------------------------------

function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(v).trim());
  if (!m) return null;
  return [Number(m[1] ?? 0), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

function compareVersions(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}

function satisfies(version: string, range: string): boolean {
  const v = parseVersion(version);
  if (!v) return false;
  const clauses = String(range).split("||").map((part) => part.trim());
  for (const clause of clauses) {
    if (clause === "" || clause === "*" || clause === "x") return true;
    const parts = clause.split(/\s+/);
    let ok = true;
    for (const part of parts) {
      let m: RegExpExecArray | null;
      if ((m = /^\^(.+)$/.exec(part))) {
        const base = parseVersion(m[1]);
        if (!base || compareVersions(v, base) < 0) { ok = false; break; }
        const upper: [number, number, number] = base[0] > 0
          ? [base[0] + 1, 0, 0]
          : base[1] > 0 ? [0, base[1] + 1, 0] : [0, 0, base[2] + 1];
        if (compareVersions(v, upper) >= 0) { ok = false; break; }
      } else if ((m = /^~(.+)$/.exec(part))) {
        const base = parseVersion(m[1]);
        if (!base || compareVersions(v, base) < 0) { ok = false; break; }
        const upper: [number, number, number] = [base[0], base[1] + 1, 0];
        if (compareVersions(v, upper) >= 0) { ok = false; break; }
      } else if ((m = /^(>=|<=|>|<|=)?(.+)$/.exec(part))) {
        const op = m[1] ?? "=";
        const base = parseVersion(m[2]);
        if (!base) { ok = false; break; }
        const cmp = compareVersions(v, base);
        if (op === ">=" && cmp < 0) { ok = false; break; }
        if (op === "<=" && cmp > 0) { ok = false; break; }
        if (op === ">" && cmp <= 0) { ok = false; break; }
        if (op === "<" && cmp >= 0) { ok = false; break; }
        if (op === "=" && cmp !== 0) { ok = false; break; }
      }
    }
    if (ok) return true;
  }
  return false;
}

// --- misc ------------------------------------------------------------------

export function which(cmd: string): string | null {
  if (!cmd) return null;
  if (cmd.includes("/") || cmd.includes("\\")) {
    try { accessSync(cmd, fsConstants.X_OK); return cmd; } catch { return null; }
  }
  const pathEnv = process.env.PATH ?? "";
  const exts = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : [""];
  for (const dir of pathEnv.split(process.platform === "win32" ? ";" : ":")) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = resolve(dir, cmd + ext);
      try {
        accessSync(candidate, fsConstants.X_OK);
        if (statSync(candidate).isFile()) return candidate;
      } catch { /* keep searching */ }
    }
  }
  return null;
}

export function stringWidth(text: string): number {
  const plain = String(text).replace(/\u001B\[[0-9;]*[A-Za-z]/g, "");
  let width = 0;
  for (const ch of plain) {
    const cp = ch.codePointAt(0) ?? 0;
    const wide = (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) || (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd);
    width += wide ? 2 : 1;
  }
  return width;
}

function globToRegExp(pattern: string): RegExp {
  let re = "^";
  const normalized = pattern.replace(/\\/g, "/");
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        i++;
        if (normalized[i + 1] === "/") { i++; re += "(?:.*/)?"; }
        else re += ".*";
      } else re += "[^/]*";
    } else if (ch === "?") re += "[^/]";
    else if (ch === "[") {
      const end = normalized.indexOf("]", i + 1);
      if (end >= 0) { re += normalized.slice(i, end + 1); i = end; }
      else re += "\\[";
    } else if (".+^${}()|\\".includes(ch)) re += `\\${ch}`;
    else re += ch;
  }
  re += "$";
  return new RegExp(re);
}

class Glob {
  pattern: string;
  constructor(pattern: string) { this.pattern = pattern; }
  match(path: string): boolean {
    const normalized = String(path).replace(/\\/g, "/").replace(/^\.\//, "");
    return globToRegExp(this.pattern).test(normalized);
  }
  scan(): string[] {
    const out: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const abs = resolve(dir, name);
        const st = statSync(abs);
        if (st.isDirectory()) walk(abs);
        else if (this.match(abs)) out.push(abs);
      }
    };
    try { walk(process.cwd()); } catch { /* ignore */ }
    return out;
  }
}

export function isMainEntry(importMetaUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  try {
    const modulePath = resolve(fileURLToPath(importMetaUrl));
    return resolve(argv1) === modulePath;
  } catch {
    return false;
  }
}

// --- Bun API object --------------------------------------------------------

export const FFIType = {
  ptr: "ptr", u32: "u32", u64: "u64", i32: "i32", bool: "bool",
} as const;

export function dlopen(): never {
  throw new Error("bun:ffi is not available under Node; portable shim required");
}

export function ptr(value: unknown): unknown {
  return value;
}

const BunShim = {
  spawnSync: spawnSyncImpl,
  spawn: spawnImpl,
  sleepSync,
  sleep,
  stdin: { text: readStdinText },
  JSONC,
  TOML,
  YAML,
  semver: { satisfies, compare: (a: string, b: string) => {
    const av = parseVersion(a);
    const bv = parseVersion(b);
    return av && bv ? compareVersions(av, bv) : 0;
  } },
  which,
  version: process.versions.node,
  stringWidth,
  main: process.argv[1] ? resolve(process.argv[1]) : "",
  Glob,
  file: fileImpl,
  markdown,
};

const nativeBun = (globalThis as any).Bun;
export const Bun = nativeBun && nativeBun.markdown ? nativeBun : BunShim;

export function installBunShim(): void {
  if (typeof (globalThis as any).Bun === "undefined") {
    (globalThis as any).Bun = BunShim;
  }
}

export default Bun;
