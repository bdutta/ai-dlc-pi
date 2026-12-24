import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const AUXILIARY_SKILL_IDS = ["issue-report", "knowledge", "outcomes-pack", "replay", "session-cost"] as const;

function parseSkill(id: string) {
  const path = join(ROOT, "core/skills", `aidlc-${id}`, "SKILL.md");
  if (!existsSync(path)) return null;
  const content = readFileSync(path, "utf8");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(content);
  const fm = m?.[1] ?? "";
  const name = /^name:\s*(.+)$/m.exec(fm)?.[1]?.trim();
  const description = /^description:\s*(.+)$/m.exec(fm)?.[1]?.trim();
  return { id, path, name, description, content };
}
export function listAuxiliarySkills() {
  return AUXILIARY_SKILL_IDS.map((id) => parseSkill(id)).filter(Boolean).map(({ content, ...rest }) => rest);
}
export function getAuxiliarySkill(id: string) {
  if (!AUXILIARY_SKILL_IDS.includes(id as any)) throw new Error(`Unknown auxiliary skill: ${id}`);
  const skill = parseSkill(id);
  if (!skill) throw new Error(`Skill ${id} missing`);
  return skill;
}
export function validateAuxiliarySkills() {
  const errors: string[] = [];
  for (const id of AUXILIARY_SKILL_IDS) {
    const s = parseSkill(id);
    if (!s) { errors.push(`missing skill ${id}`); continue; }
    if (!s.name) errors.push(`skill ${id} missing name`);
    if (!s.description) errors.push(`skill ${id} missing description`);
    if (s.name !== `aidlc-${id}` && s.name !== id) errors.push(`skill ${id} name mismatch: ${s.name}`);
  }
  return { ok: errors.length === 0, errors, skills: listAuxiliarySkills() };
}
