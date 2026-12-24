import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_MEMBERS } from "../extensions/adapters/guards.ts";
import { REGISTERED_GUARDS, GUARD_GAPS, assertNoAdvisoryOnlyGuards, HOST_GUARD_CAPABILITIES } from "../extensions/adapters/guard-gaps.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("registered guards all hard-block and omitted guards are documented with reason/seam", () => {
  assert.equal(HOST_GUARD_CAPABILITIES.pi.toolCallHardBlock, true);
  assert.equal(HOST_GUARD_CAPABILITIES.pig.toolCallHardBlock, true);
  assert.equal(REGISTERED_GUARDS.length, 4);
  assert.doesNotThrow(() => assertNoAdvisoryOnlyGuards(REGISTERED_GUARDS, GUARD_GAPS));
  for (const member of GUARD_MEMBERS) {
    const registered = REGISTERED_GUARDS.some((r) => r.id === member.id);
    const gap = GUARD_GAPS.find((g) => g.guard === member.id);
    assert.ok(registered || gap, `guard ${member.id} neither registered nor documented`);
    if (gap) {
      assert.ok(gap.reason.length > 0);
      assert.ok(gap.seam.length > 0);
    }
  }
});

test("advisory-only guard registration is rejected", () => {
  assert.throws(() => assertNoAdvisoryOnlyGuards([
    ...REGISTERED_GUARDS,
    { id: "plan-approval", advisoryOnly: true },
  ], GUARD_GAPS), /Advisory-only guard/);
});

test("GATE-GAPS.md documents all four guards and tool_call seam", () => {
  const doc = readFileSync(join(ROOT, "docs/GATE-GAPS.md"), "utf8");
  for (const name of ["state-transition", "plan-approval", "reviewer-scope", "review-freeze"]) {
    assert.ok(doc.includes(name), `missing ${name} in docs/GATE-GAPS.md`);
  }
  assert.match(doc, /tool_call/);
});
