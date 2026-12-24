import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateDirective } from "../core/tools/aidlc-directive.ts";
import { parseDirectiveJson } from "../extensions/adapters/conductor.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const golden = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/golden/directives.json"), "utf8"));
const sampleDirective = JSON.parse(golden.stdout.trim());

test("known golden print directive validates", () => {
  const result = validateDirective(sampleDirective);
  assert.equal(result.valid, true);
});

test("malformed directives fail validation", () => {
  for (const bad of [null, [], "x", {}, { kind: "unknown" }]) {
    const result = validateDirective(bad);
    assert.equal(result.valid, false, `expected invalid for ${JSON.stringify(bad)}`);
    assert.ok(result.errors.length > 0);
  }
});

test("parseDirectiveJson rejects invalid JSON and invalid directive shapes", () => {
  assert.throws(() => parseDirectiveJson("not json"), /not valid JSON/);
  assert.throws(() => parseDirectiveJson(JSON.stringify({ kind: "print" })), /invalid directive/);
  const parsed = parseDirectiveJson(golden.stdout.trim());
  assert.equal(parsed.directive.kind, "print");
  assert.equal(parsed.raw, golden.stdout.trim());
});
