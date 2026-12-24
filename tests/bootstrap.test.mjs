import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initProject, writeManagedBlock, MANAGED_MARKERS } from "../extensions/adapters/bootstrap.ts";

test("managed block preserves user content and is idempotent", () => {
  const userBefore = "node_modules/\n# user comment\n";
  let out = writeManagedBlock(userBefore, MANAGED_MARKERS.gitignore, ["aidlc/active-space", "aidlc/.aidlc-engine/"]);
  const userAfter = "\n# after user line\n";
  out = out + userAfter;
  assert.match(out, /node_modules\//);
  assert.match(out, /# user comment/);
  assert.match(out, /# AI-DLC:begin gitignore/);
  assert.match(out, /# after user line/);
  const again = writeManagedBlock(out, MANAGED_MARKERS.gitignore, ["aidlc/active-space", "aidlc/.aidlc-engine/"]);
  assert.equal(again, out);
  assert.equal((out.match(/AI-DLC:begin gitignore/g) ?? []).length, 1);
});

test("initProject creates runtime tree/config/managed blocks for pi and pig", () => {
  for (const harness of ["pi", "pig"]) {
    const dir = mkdtempSync(join(tmpdir(), `aidlc-init-${harness}-`));
    try {
      const res = initProject({ projectDir: dir, harness });
      assert.equal(res.ok, true);
      assert.ok(existsSync(join(dir, "aidlc/active-space")));
      assert.ok(existsSync(join(dir, "aidlc/.aidlc-engine/.gitignore")));
      assert.ok(existsSync(join(dir, "aidlc.settings.json")));
      assert.ok(existsSync(join(dir, ".gitignore")));
      assert.ok(existsSync(join(dir, ".gitattributes")));
      assert.match(readFileSync(join(dir, ".gitignore"), "utf8"), /AI-DLC:begin gitignore/);
      assert.match(readFileSync(join(dir, ".gitattributes"), "utf8"), /AI-DLC:begin gitattributes/);
      assert.ok(existsSync(join(dir, harness === "pig" ? ".pig" : ".pi", "aidlc.json")));
      assert.ok(res.created.length > 0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test("initProject idempotent, preserves existing state/settings/user lines, dryRun writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-init-preserve-"));
  try {
    writeFileSync(join(dir, ".gitignore"), "node_modules/\n");
    const first = initProject({ projectDir: dir, harness: "pi", intent: "keep-12345678" });
    const statePath = join(dir, "aidlc/spaces/default/intents/keep-12345678/aidlc-state.md");
    writeFileSync(statePath, "# Existing State\n- **State Version**: 8\n");
    const settings = JSON.parse(readFileSync(join(dir, "aidlc.settings.json"), "utf8"));
    writeFileSync(join(dir, "aidlc.settings.json"), JSON.stringify({ ...settings, custom: "keep" }, null, 2));
    const second = initProject({ projectDir: dir, harness: "pi", intent: "keep-12345678" });
    assert.equal(readFileSync(statePath, "utf8"), "# Existing State\n- **State Version**: 8\n");
    assert.equal(JSON.parse(readFileSync(join(dir, "aidlc.settings.json"), "utf8")).custom, "keep");
    assert.match(readFileSync(join(dir, ".gitignore"), "utf8"), /node_modules\//);
    assert.equal((readFileSync(join(dir, ".gitignore"), "utf8").match(/AI-DLC:begin gitignore/g) ?? []).length, 1);
    assert.ok(second.updated.includes("aidlc.settings.json") || second.skipped.includes("aidlc.settings.json"));
    const dry = join(dir, "dry-project");
    const dryRes = initProject({ projectDir: dry, harness: "pig", dryRun: true });
    assert.equal(dryRes.dryRun, true);
    assert.equal(existsSync(join(dry, "aidlc")), false);
    assert.equal(first.ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
