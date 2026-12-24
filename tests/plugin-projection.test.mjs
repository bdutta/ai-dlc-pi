import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validatePlugin, discoverPlugins, createPluginTemplate, projectPluginForHarness, applyPluginProjection } from "../extensions/adapters/plugins.ts";

test("scaffold, validate, discover and project plugin for pi/pig", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-plugin-"));
  try {
    const pluginDir = join(dir, "plugins/demo");
    createPluginTemplate(pluginDir, "demo");
    const manifest = JSON.parse(readFileSync(join(pluginDir, "plugin.json"), "utf8"));
    manifest.contributions.stages = ["stages/review.md"];
    writeFileSync(join(pluginDir, "stages/review.md"), "# Review stage\n");
    writeFileSync(join(pluginDir, "plugin.json"), JSON.stringify(manifest, null, 2));
    const v = validatePlugin(pluginDir);
    assert.equal(v.ok, true, v.errors.join("; "));
    assert.deepEqual(v.contributions.map((c) => c.kind), ["stages"]);
    const found = discoverPlugins(dir);
    assert.equal(found.length, 1);
    assert.equal(found[0].ok, true);
    const pPi = projectPluginForHarness(v, "pi");
    const pPig = projectPluginForHarness(v, "pig");
    assert.equal(pPi.targetDir, ".pi/plugins/demo");
    assert.equal(pPig.targetDir, ".pig/plugins/demo");
    const applied = applyPluginProjection(v, "pig", dir);
    assert.equal(applied.ok, true);
    assert.ok(readFileSync(join(dir, ".pig/plugins/demo/.aidlc-plugin-projection.json"), "utf8").includes("demo"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("malformed manifests and escaping/duplicate contributions rejected", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-plugin-bad-"));
  try {
    writeFileSync(join(dir, "plugin.json"), JSON.stringify({ name: "Bad Name", version: "x", contributions: { evil: ["x"], stages: ["../escape.md", "a.md", "a.md"] } }));
    const v = validatePlugin(dir);
    assert.equal(v.ok, false);
    assert.ok(v.errors.some((e) => /invalid plugin name/.test(e)));
    assert.ok(v.errors.some((e) => /unknown contribution kind/.test(e)));
    assert.ok(v.errors.some((e) => /escapes plugin/.test(e)));
    assert.ok(v.errors.some((e) => /duplicate contribution/.test(e)));
    const targetRoot = mkdtempSync(join(tmpdir(), "aidlc-plugin-overwrite-"));
    try {
      const existing = join(targetRoot, ".pi/plugins/demo");
      mkdirSync(existing, { recursive: true });
      writeFileSync(join(existing, "important.txt"), "keep");
      const r = applyPluginProjection({ dir, manifest: { name: "demo" }, contributions: [] }, "pi", targetRoot);
      assert.equal(r.ok, false);
      assert.match(r.error, /refusing to overwrite/);
    } finally { rmSync(targetRoot, { recursive: true, force: true }); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
