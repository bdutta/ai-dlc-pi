import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureWorkspaceTree } from "../extensions/adapters/workspace.ts";
import { initProject } from "../extensions/adapters/bootstrap.ts";
import { runDoctor, formatDoctorReport } from "../extensions/adapters/doctor.ts";

test("doctor reports missing runtime/trust/config/state with actionable fixes on fresh project", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-doc-fresh-"));
  try {
    for (const harness of ["pi", "pig"]) {
      const res = runDoctor({ projectDir: dir, harness });
      assert.equal(res.harness, harness);
      const ids = res.checks.map((c) => c.id);
      for (const id of ["install", "runtime-tree", "trust", "config", "state-version", "model-policy", "harness-tree"]) assert.ok(ids.includes(id), id);
      assert.equal(res.checks.find((c) => c.id === "runtime-tree").status, "warn");
      assert.ok(res.checks.find((c) => c.id === "runtime-tree").fix);
      assert.equal(res.checks.find((c) => c.id === "model-policy").status, "ok");
      assert.match(res.checks.find((c) => c.id === "model-policy").summary, harness === "pig" ? /PiG/ : /Pi/);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("doctor healthy after bootstrap with state version 8 and trusted env", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-doc-healthy-"));
  try {
    initProject({ projectDir: dir, harness: "pig", intent: "demo-12345678" });
    const statePath = join(dir, "aidlc/spaces/default/intents/demo-12345678/aidlc-state.md");
    writeFileSync(statePath, "# State\n\n## Project Information\n- **State Version**: 8\n");
    const res = runDoctor({ projectDir: dir, harness: "pig", env: { PIG_TRUSTED: "1" } });
    assert.equal(res.ok, true);
    assert.equal(res.checks.find((c) => c.id === "runtime-tree").status, "ok");
    assert.equal(res.checks.find((c) => c.id === "trust").status, "ok");
    assert.equal(res.checks.find((c) => c.id === "state-version").status, "ok");
    assert.equal(res.stateVersion, 8);
    assert.match(formatDoctorReport(res), /healthy/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("doctor flags unsupported state version as error with fix", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-doc-badstate-"));
  try {
    initProject({ projectDir: dir, harness: "pi", intent: "demo-12345678" });
    const statePath = join(dir, "aidlc/spaces/default/intents/demo-12345678/aidlc-state.md");
    writeFileSync(statePath, "# State\n\n## Project Information\n- **State Version**: 3\n");
    const res = runDoctor({ projectDir: dir, harness: "pi", trust: true });
    const check = res.checks.find((c) => c.id === "state-version");
    assert.equal(check.status, "error");
    assert.match(check.summary, /unsupported state version 3/);
    assert.ok(check.fix);
    assert.equal(res.ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
