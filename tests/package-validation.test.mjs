import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { packageInventory, validatePackage, trustGuidance } from "../extensions/adapters/packaging.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("package inventory declares explicit non-wildcard members and bin", () => {
  const inv = packageInventory();
  assert.equal(inv.ok, true, inv.errors.join("; "));
  assert.equal(inv.explicitMembers, true);
  assert.deepEqual(inv.piMembers.extensions, ["./extensions/index.ts"]);
  assert.equal(inv.piMembers.skills.length, 5);
  assert.equal(inv.binEntries.aidlc, "./bin/aidlc");
  assert.equal(inv.missingMembers.length, 0);
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.ok(Array.isArray(pkg.pi.extensions) && !pkg.pi.extensions.some((m) => m.includes("*")));
});

test("validatePackage passes PiG validation flow when pig present and documents fallback", (t) => {
  const res = validatePackage();
  if (res.pigPackageValidate === null) {
    assert.match(res.fallbackNote, /pig binary unavailable|fallback/);
    t.skip("pig binary unavailable");
    return;
  }
  assert.equal(res.pigPackageValidate.status, 0);
  assert.equal(res.pigInstallValidate.status, 0);
  assert.equal(res.pigInstallValidate.json.valid, true);
  assert.equal(res.pigInstallValidate.json.registered, true);
  assert.equal(res.ok, true, JSON.stringify(res));
});

test("trust guidance documents saved trust, untrusted behavior and --approve", () => {
  const g = trustGuidance();
  assert.match(g.savedDecisions, /~\/\.pig\/agent\/trust\.json/);
  assert.match(g.untrustedProjectBehavior, /untrusted|trusted/i);
  assert.match(g.printMode, /--approve/);
});
