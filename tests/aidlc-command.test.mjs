import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { parseAidlcArgs, engineArgsFor, runAidlcCommand } from "../extensions/commands/aidlc-command.ts";

test("parser supports all flags and preserves request", () => {
  assert.deepEqual(parseAidlcArgs("--help").command, "help");
  assert.deepEqual(parseAidlcArgs("--version").command, "version");
  const p = parseAidlcArgs('--stage requirements-analysis --phase inception --scope feature --depth minimal --test-strategy comprehensive --project-type brownfield add login');
  assert.equal(p.command, "run");
  assert.deepEqual(p.flags, { stage: "requirements-analysis", phase: "inception", scope: "feature", depth: "minimal", testStrategy: "comprehensive", projectType: "brownfield" });
  assert.equal(p.request, "add login");
  assert.equal(parseAidlcArgs("--resume").command, "resume");
  assert.equal(parseAidlcArgs("compose build checkout").command, "compose");
  assert.equal(parseAidlcArgs("--status").command, "status");
  assert.equal(parseAidlcArgs("init").command, "init");
  assert.equal(parseAidlcArgs("--doctor").command, "doctor");
  assert.equal(parseAidlcArgs("--bogus").command, "error");
  assert.equal(parseAidlcArgs("--scope").command, "error");
});

test("engineArgsFor maps flags without rewriting", () => {
  assert.deepEqual(engineArgsFor(parseAidlcArgs("--stage requirements-analysis --project-type brownfield do work")), ["next", "--stage", "requirements-analysis", "--project-type", "brownfield", "do work"]);
  assert.deepEqual(engineArgsFor(parseAidlcArgs("--resume")), ["next", "--resume"]);
  assert.deepEqual(engineArgsFor(parseAidlcArgs("compose add login")), ["next", "compose", "add login"]);
});

test("runAidlcCommand routes flags to engine and handles status/error/version", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cmd-"));
  try {
    const paths = ensureWorkspaceTree(dir, { intent: "demo-12345678" });
    writeFileSync(paths.stateFile, "# State\n\n## Project Information\n- **Scope**: feature\n\n## Stage Progress\n- [x] workspace-scaffold — EXECUTE\n- [-] requirements-analysis — EXECUTE\n- [ ] units-generation — EXECUTE\n");
    const status = await runAidlcCommand("--status", { projectDir: dir });
    assert.equal(status.ok, true);
    assert.match(status.output, /requirements-analysis/);
    assert.match(status.output, /1\/3/);
    const empty = await runAidlcCommand("--status", { projectDir: mkdtempSync(join(tmpdir(), "aidlc-empty-")) });
    assert.match(empty.output, /no active workflow/);
    const ver = await runAidlcCommand("--version", { projectDir: dir });
    assert.match(ver.output, /2\.12\.0/);
    const bad = await runAidlcCommand("--nope", { projectDir: dir });
    assert.equal(bad.ok, false);
    let seen = null;
    const runner = (args, o) => { seen = { args, o }; return { raw: '{"kind":"print","message":"ok"}', directive: { kind: "print", message: "ok" } }; };
    const routed = await runAidlcCommand("--resume --scope feature", { projectDir: dir, nextDirective: runner });
    assert.equal(routed.ok, true);
    assert.deepEqual(seen.args, ["next", "--resume", "--scope", "feature"]);
    assert.equal(routed.output, '{"kind":"print","message":"ok"}');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
