import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export function packageInventory(root = ROOT) {
  const pkgPath = join(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const members = [...(pkg.pi?.extensions ?? []), ...(pkg.pi?.skills ?? [])];
  const explicitMembers = Array.isArray(pkg.pi?.extensions) && pkg.pi.extensions.length > 0 && !pkg.pi.extensions.some((m: string) => m.includes("*"));
  const missingMembers = members.filter((m: string) => !m.includes("*") && !existsSync(resolve(root, m)));
  const errors: string[] = [];
  if (!explicitMembers) errors.push("pi.extensions must list explicit members (no wildcard-only membership)");
  if (!Array.isArray(pkg.pi?.skills)) errors.push("pi.skills must be an explicit array");
  if (missingMembers.length) errors.push(`missing members: ${missingMembers.join(", ")}`);
  return { ok: errors.length === 0, piMembers: { extensions: pkg.pi?.extensions ?? [], skills: pkg.pi?.skills ?? [] }, binEntries: pkg.bin ?? {}, explicitMembers, missingMembers, errors };
}

export function validatePackage(root = ROOT) {
  const inventory = packageInventory(root);
  const probe = spawnSync("pig", ["--version"], { encoding: "utf8" });
  if (probe.error || probe.status !== 0) {
    return { ok: inventory.ok, inventory, pigPackageValidate: null, pigInstallValidate: null, fallbackNote: "pig binary unavailable; use documented pi/native validation fallback and standalone bin/aidlc" };
  }
  const configHome = mkdtempSync(join(tmpdir(), "aidlc-pkg-"));
  try {
    const pkg = spawnSync("pig", ["package", "validate", root, "--json"], { cwd: root, encoding: "utf8", timeout: 60000 });
    const inst = spawnSync("pig", ["install", "--validate-only", "--json", root], { cwd: root, encoding: "utf8", timeout: 60000, env: { ...process.env, PIG_CODING_AGENT_DIR: configHome } });
    const parseJson = (raw: string) => {
      const t = raw.trim();
      try { return JSON.parse(t); } catch { try { return JSON.parse(t.split("\n").pop() ?? ""); } catch { return null; } }
    };
    const pkgJson = parseJson(pkg.stdout ?? "");
    const instJson = parseJson(inst.stdout ?? "");
    const ok = inventory.ok && pkg.status === 0 && inst.status === 0 && instJson?.valid === true && instJson?.registered === true;
    return { ok, inventory, pigPackageValidate: { status: pkg.status, json: pkgJson }, pigInstallValidate: { status: inst.status, json: instJson }, fallbackNote: null };
  } finally { rmSync(configHome, { recursive: true, force: true }); }
}

export function trustGuidance() {
  return {
    savedDecisions: "~/.pig/agent/trust.json keyed by canonical project path (ancestor inheritance)",
    untrustedProjectBehavior: "Project-local extensions/skills load only in a trusted project; global configuration alone is used until trusted",
    printMode: "Print/JSON/RPC modes cannot prompt; pass --approve or save trust first",
    commands: ["/trust", "pig install ./ --approve", "pig install ./ --validate-only --json"],
  };
}
