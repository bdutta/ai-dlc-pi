import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AUXILIARY_SKILL_IDS, listAuxiliarySkills, getAuxiliarySkill, validateAuxiliarySkills } from "../extensions/adapters/skills.ts";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("all five auxiliary skills are listable, readable and valid", () => {
  assert.deepEqual([...AUXILIARY_SKILL_IDS], ["issue-report", "knowledge", "outcomes-pack", "replay", "session-cost"]);
  const list = listAuxiliarySkills();
  assert.equal(list.length, 5);
  for (const s of list) {
    assert.ok(s.name && s.description, s.id);
    assert.ok(existsSync(s.path));
  }
  assert.match(getAuxiliarySkill("issue-report").content, /issue-report|Issue/i);
  assert.throws(() => getAuxiliarySkill("nope"), /Unknown auxiliary skill/);
  const v = validateAuxiliarySkills();
  assert.equal(v.ok, true, v.errors.join("; "));
});

test("package manifest explicitly declares all five skill members", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.pi.skills.length, 5);
  for (const m of pkg.pi.skills) {
    assert.ok(existsSync(resolve(ROOT, m)), m);
  }
});
