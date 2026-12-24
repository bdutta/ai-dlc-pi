#!/usr/bin/env node
// Deterministically catalogue Bun-only APIs in the vendored core/ snapshot.
// Usage:
//   node scripts/catalogue-bun-api.mjs          # print manifest JSON
//   node scripts/catalogue-bun-api.mjs --write  # rewrite core-compat-manifest.json
//   node scripts/catalogue-bun-api.mjs --check  # exit 1 if manifest is stale

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE_DIR = join(ROOT, "core");
const MANIFEST_PATH = join(ROOT, "core-compat-manifest.json");

const SHIM_MAP = {
  "Bun.spawnSync": "compat/bun-shim.ts#spawnSync (node:child_process.spawnSync)",
  "Bun.spawn": "compat/bun-shim.ts#spawn (node:child_process.spawn)",
  "Bun.sleepSync": "compat/bun-shim.ts#sleepSync (Atomics.wait)",
  "Bun.sleep": "compat/bun-shim.ts#sleep (setTimeout)",
  "Bun.markdown": "compat/bun-shim.ts#markdown (fingerprint-equivalent renderer)",
  "Bun.stdin": "compat/bun-shim.ts#stdin (process.stdin text reader)",
  "Bun.JSONC": "compat/bun-shim.ts#JSONC.parse",
  "Bun.TOML": "compat/bun-shim.ts#TOML.parse (smol-toml)",
  "Bun.semver": "compat/bun-shim.ts#semver",
  "Bun.which": "compat/bun-shim.ts#which (PATH scan)",
  "Bun.version": "compat/bun-shim.ts#version",
  "Bun.YAML": "compat/bun-shim.ts#YAML.parse",
  "Bun.stringWidth": "compat/bun-shim.ts#stringWidth",
  "Bun.main": "compat/bun-shim.ts#main",
  "Bun.Glob": "compat/bun-shim.ts#Glob (node:fs.globSync)",
  "Bun.file": "compat/bun-shim.ts#file (node:fs read/write)",
  "bun:ffi": "compat/bun-shim.ts (portable fs lock/record replacements)",
  "bun-shebang": "patched to #!/usr/bin/env node",
  "import-meta-main": "compat/bun-shim.ts#isMainEntry (Node import.meta.main compatible)",
};

const TEXT_EXT = new Set([
  ".ts", ".md", ".json", ".jsonc", ".toml", ".txt", ".yaml", ".yml", ".js", ".mjs", ".cjs", ".sh",
]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else if (TEXT_EXT.has(name.slice(name.lastIndexOf(".")) || "") || !name.includes(".")) out.push(abs);
  }
  return out;
}

function shimFor(symbol) {
  if (symbol.startsWith("bun:")) return SHIM_MAP["bun:ffi"] ?? SHIM_MAP["bun:import"] ?? "compat/bun-shim.ts";
  return SHIM_MAP[symbol] ?? null;
}

export function scan() {
  const files = walk(CORE_DIR);
  const sites = [];
  for (const abs of files) {
    const file = relative(ROOT, abs);
    const text = readFileSync(abs, "utf8");
    const lines = text.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      if (lineNo === 1 && line.trim() === "#!/usr/bin/env bun") {
        sites.push({
          file, line: lineNo, col: 1, kind: "bun-shebang", symbol: "bun-shebang",
          shim: SHIM_MAP["bun-shebang"],
          context: line.trim(),
        });
      }
      for (const m of line.matchAll(/\bBun\.([A-Za-z0-9_]+)/g)) {
        const symbol = `Bun.${m[1]}`;
        sites.push({
          file, line: lineNo, col: (m.index ?? 0) + 1, kind: "bun-global", symbol,
          shim: shimFor(symbol),
          context: line.trim().slice(0, 200),
        });
      }
      for (const m of line.matchAll(/from\s+["'](bun:[^"']+)["']/g)) {
        const symbol = m[1];
        sites.push({
          file, line: lineNo, col: (m.index ?? 0) + 1, kind: "bun-import", symbol,
          shim: shimFor(symbol),
          context: line.trim().slice(0, 200),
        });
      }
      if (/\bimport\.meta\.main\b/.test(line)) {
        sites.push({
          file, line: lineNo, col: (line.indexOf("import.meta.main") + 1), kind: "import-meta-main", symbol: "import.meta.main",
          shim: SHIM_MAP["import-meta-main"],
          context: line.trim().slice(0, 200),
        });
      }
    });
  }
  sites.sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1
      : a.line - b.line || (a.col ?? 0) - (b.col ?? 0) || a.kind.localeCompare(b.kind) || a.symbol.localeCompare(b.symbol));
  const symbols = {};
  for (const s of sites) symbols[s.symbol] = (symbols[s.symbol] ?? 0) + 1;
  return {
    upstream: {
      repo: "awslabs/aidlc-workflows",
      version: "2.12.0",
      commit: "3ddf616bceee11076d34d7617dadbbd5a9741282",
    },
    generated_by: "scripts/catalogue-bun-api.mjs",
    summary: {
      file_count: files.length,
      site_count: sites.length,
      distinct_symbols: Object.keys(symbols).sort(),
      symbol_counts: Object.fromEntries(Object.entries(symbols).sort(([a], [b]) => a.localeCompare(b))),
    },
    shim_map: Object.fromEntries(Object.entries(SHIM_MAP).sort(([a], [b]) => a.localeCompare(b))),
    sites,
    patches: [],
    transformations: [],
  };
}

function existingManifestExtras() {
  if (!existsSync(MANIFEST_PATH)) return { patches: [], transformations: [] };
  try {
    const prev = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    return {
      patches: prev.patches ?? [],
      transformations: prev.transformations ?? [],
    };
  } catch {
    return { patches: [], transformations: [] };
  }
}

const isDirect = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  const manifest = scan();
  const extras = existingManifestExtras();
  manifest.patches = extras.patches;
  manifest.transformations = extras.transformations;
  const out = JSON.stringify(manifest, null, 2) + "\n";
  if (process.argv.includes("--write")) {
    writeFileSync(MANIFEST_PATH, out);
    console.log(`wrote ${relative(ROOT, MANIFEST_PATH)}: ${manifest.summary.site_count} sites, ${manifest.summary.distinct_symbols.length} distinct symbols`);
  } else if (process.argv.includes("--check")) {
    if (!existsSync(MANIFEST_PATH)) {
      console.error("core-compat-manifest.json is missing; run --write");
      process.exit(1);
    }
    const current = readFileSync(MANIFEST_PATH, "utf8");
    if (current !== out) {
      console.error("core-compat-manifest.json is stale; run node scripts/catalogue-bun-api.mjs --write");
      process.exit(1);
    }
    console.log(`manifest ok: ${manifest.summary.site_count} sites`);
  } else {
    process.stdout.write(out);
  }
}
