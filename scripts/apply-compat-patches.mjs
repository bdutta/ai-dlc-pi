#!/usr/bin/env node
// Idempotently apply the enumerated Bun->Node runtime compatibility seams to
// vendored core/ TypeScript files. Re-runnable after re-vendoring (CORE-04).
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = join(ROOT, "core");
const SHIM = join(ROOT, "compat/bun-shim.ts");
const doc = process.argv.includes("--write");
const changed = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else if (name.endsWith(".ts")) out.push(abs);
  }
  return out;
}

for (const abs of walk(CORE)) {
  let text = readFileSync(abs, "utf8");
  const original = text;
  const hasBun = /\bBun\./.test(text) || /from\s+["']bun:/.test(text);
  const hasMain = /\bimport\.meta\.main\b/.test(text);
  const hasShebang = text.startsWith("#!/usr/bin/env bun");
  const hasRequire = /\brequire\(/.test(text);
  if (!hasBun && !hasMain && !hasShebang && !hasRequire) continue;

  const relRaw = relative(dirname(abs), SHIM).split(sep).join("/");
  const rel = relRaw.startsWith(".") ? relRaw : `./${relRaw}`;

  if (hasShebang) text = text.replace(/^#!\/usr\/bin\/env bun/, "#!/usr/bin/env node");

  // Replace unshimmable bun:ffi import source with the central compatibility module.
  text = text.replace(/from\s+["']bun:[^"']+["']/g, `from "${rel}"`);
  text = text.replace(/(["'])(\.\.?\/[^"']*)\.js\1/g, "$1$2.ts$1");
  if (hasMain) text = text.replace(/\bimport\.meta\.main\b/g, "isMainEntry(import.meta.url, process.argv[1])");

  // Inject the shim import once, right after any shebang line.
  if (!text.includes(`compat/bun-shim.ts`)) {
    const importLine = hasMain
      ? `import { isMainEntry } from "${rel}";`
      : `import "${rel}";`;
    if (text.startsWith("#!")) {
      const nl = text.indexOf("\n");
      text = text.slice(0, nl + 1) + importLine + "\n" + text.slice(nl + 1);
    } else {
      text = importLine + "\n" + text;
    }
  }
  if (hasRequire && !text.includes("createRequire(import.meta.url)")) {
    const reqLines = `import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);`;
    if (text.startsWith("#!")) {
      const nl = text.indexOf("\n");
      text = text.slice(0, nl + 1) + reqLines + "\n" + text.slice(nl + 1);
    } else {
      text = reqLines + "\n" + text;
    }
  }

  if (text !== original) {
    changed.push(relative(ROOT, abs).split(sep).join("/"));
    if (doc) writeFileSync(abs, text);
  }
}

if (doc) {
  console.log(`patched ${changed.length} core files`);
} else {
  console.log(`would patch ${changed.length} core files`);
  for (const f of changed) console.log(f);
}
