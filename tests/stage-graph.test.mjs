import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stages = JSON.parse(readFileSync(join(ROOT, "core/tools/data/stage-graph.json"), "utf8"));
const grid = JSON.parse(readFileSync(join(ROOT, "core/tools/data/scope-grid.json"), "utf8"));

test("compiled stage graph has 33 unique stages across 5 phases", () => {
  assert.equal(stages.length, 33);
  assert.equal(new Set(stages.map((s) => s.slug)).size, 33);
  assert.deepEqual([...new Set(stages.map((s) => s.phase))].sort(), ["construction", "ideation", "inception", "initialization", "operation"]);
});

test("every compiled stage has a matching source markdown definition", () => {
  const disk = new Set();
  for (const phase of ["initialization", "ideation", "inception", "construction", "operation"]) {
    for (const f of readdirSync(join(ROOT, "core/aidlc-common/stages", phase))) {
      if (f.endsWith(".md")) disk.add(f.replace(/\.md$/, ""));
    }
  }
  assert.equal(disk.size, 33);
  assert.deepEqual(new Set(stages.map((s) => s.slug)), disk);
});

test("scope grid has 11 scopes matching scope files and covers all stages", () => {
  const scopes = Object.keys(grid).sort();
  assert.equal(scopes.length, 11);
  const files = readdirSync(join(ROOT, "core/scopes"))
    .filter((f) => f.startsWith("aidlc-") && f.endsWith(".md"))
    .map((f) => f.slice("aidlc-".length, -3))
    .sort();
  assert.deepEqual(scopes, files);
  for (const scope of scopes) {
    const entries = grid[scope].stages;
    assert.equal(Object.keys(entries).length, 33, `scope ${scope} missing stage entries`);
    for (const s of stages) {
      assert.ok(entries[s.slug] === "EXECUTE" || entries[s.slug] === "SKIP", `scope ${scope} bad grid value for ${s.slug}`);
    }
  }
});

test("14 agent personas and 14 knowledge layers exist", () => {
  const agents = readdirSync(join(ROOT, "core/agents")).filter((f) => /^aidlc-.+-agent\.md$/.test(f)).sort();
  assert.equal(agents.length, 14);
  const knowledgeDirs = readdirSync(join(ROOT, "core/knowledge"), { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== "aidlc-shared")
    .map((e) => e.name)
    .sort();
  assert.equal(knowledgeDirs.length, 14);
  assert.deepEqual(agents.map((f) => f.replace(/\.md$/, "")), knowledgeDirs);
  assert.ok(readdirSync(join(ROOT, "core/knowledge")).includes("aidlc-shared"));
});

test("node core/tools/aidlc-graph.ts compile --check exits 0", () => {
  const r = spawnSync(process.execPath, ["core/tools/aidlc-graph.ts", "compile", "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
