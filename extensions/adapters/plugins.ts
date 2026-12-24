import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
export const PLUGIN_CONTRIBUTIONS = ["stages", "agents", "scopes", "sensors", "contributions"] as const;

export function validatePlugin(pluginDir: string) {
  const errors: string[] = [];
  const manifestPath = join(pluginDir, "plugin.json");
  if (!existsSync(manifestPath)) return { ok: false, errors: ["plugin.json missing"], contributions: [] };
  let manifest: any;
  try { manifest = JSON.parse(readFileSync(manifestPath, "utf8")); } catch (e: any) { return { ok: false, errors: [`invalid JSON: ${e.message}`], contributions: [] }; }
  if (!manifest || typeof manifest.name !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(manifest.name)) errors.push("invalid plugin name");
  if (!manifest.version || !/^\d+\.\d+\.\d+/.test(String(manifest.version))) errors.push("invalid plugin version");
  const contributions: Array<{ kind: string; path: string }> = [];
  const seen = new Set<string>();
  for (const [kind, values] of Object.entries(manifest.contributions ?? {})) {
    if (!PLUGIN_CONTRIBUTIONS.includes(kind as any)) { errors.push(`unknown contribution kind: ${kind}`); continue; }
    if (!Array.isArray(values)) { errors.push(`contributions.${kind} must be an array`); continue; }
    for (const p of values) {
      if (typeof p !== "string" || p === "" || isAbsolute(p)) { errors.push(`invalid contribution path for ${kind}`); continue; }
      const abs = resolve(pluginDir, p);
      const rel = relative(resolve(pluginDir), abs);
      if (rel.startsWith("..") || isAbsolute(rel)) { errors.push(`contribution path escapes plugin: ${p}`); continue; }
      const key = `${kind}:${p}`;
      if (seen.has(key)) { errors.push(`duplicate contribution: ${key}`); continue; }
      seen.add(key);
      contributions.push({ kind, path: abs });
    }
  }
  return { ok: errors.length === 0, errors, contributions, manifest };
}
export function discoverPlugins(projectDir: string) {
  const found: string[] = [];
  for (const root of [join(projectDir, "plugins"), join(projectDir, "aidlc/plugins")]) {
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root)) if (existsSync(join(root, name, "plugin.json"))) found.push(join(root, name));
  }
  return found.sort().map((dir) => ({ dir, ...validatePlugin(dir) }));
}
export function createPluginTemplate(dir: string, name: string) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error("invalid plugin name");
  mkdirSync(dir, { recursive: true });
  for (const d of ["stages", "agents", "scopes", "sensors", "contributions"]) mkdirSync(join(dir, d), { recursive: true });
  const manifest = { name, version: "0.1.0", description: `${name} AI-DLC plugin`, contributions: { stages: [], agents: [], scopes: [], sensors: [], contributions: [] } };
  writeFileSync(join(dir, "plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(dir, "README.md"), `# ${name}\nStrict-additive AI-DLC plugin.\n`);
  return { ok: true, dir, manifest };
}
export function projectPluginForHarness(plugin: { dir: string; manifest: any; contributions?: any[] }, harness: "pi" | "pig") {
  const root = harness === "pig" ? ".pig/plugins" : ".pi/plugins";
  const name = plugin.manifest?.name ?? "plugin";
  return { harness, plugin: name, targetDir: `${root}/${name}`, membership: { extensions: [], skills: [], plugins: [`${root}/${name}`] }, contributions: plugin.contributions ?? [] };
}
export function applyPluginProjection(plugin: any, harness: "pi" | "pig", targetRoot: string) {
  const projection = projectPluginForHarness(plugin, harness);
  const target = resolve(targetRoot, projection.targetDir);
  if (existsSync(target)) {
    const marker = join(target, ".aidlc-plugin-projection.json");
    if (!existsSync(marker)) return { ok: false, error: `refusing to overwrite non-plugin target ${target}` };
  }
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, ".aidlc-plugin-projection.json"), JSON.stringify({ name: projection.plugin, harness, source: plugin.dir }, null, 2) + "\n");
  return { ok: true, projection, target };
}
