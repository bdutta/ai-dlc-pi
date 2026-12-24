import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initProject } from "../extensions/adapters/bootstrap.ts";
import { getConfig, setConfig, listConfig, configDiagnostics } from "../extensions/adapters/config.ts";
import { onboardingGuidance } from "../extensions/commands/onboarding.ts";
import { trustGuidance } from "../extensions/adapters/packaging.ts";

test("config get/set/list round-trip, local override and invalid rejection", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-config-"));
  try {
    writeFileSync(join(dir, "aidlc.settings.json"), JSON.stringify({ scope: "feature", keep: "yes" }));
    assert.equal(getConfig({ projectDir: dir, key: "scope" }).value, "feature");
    assert.equal(setConfig({ projectDir: dir, key: "depth", value: "minimal" }).ok, true);
    assert.equal(setConfig({ projectDir: dir, key: "depth", value: "comprehensive", scope: "local" }).ok, true);
    assert.equal(getConfig({ projectDir: dir, key: "depth" }).value, "comprehensive");
    const cfg = getConfig({ projectDir: dir }).config;
    assert.equal(cfg.keep, "yes");
    assert.equal(listConfig({ projectDir: dir }).entries.some((e) => e.key === "depth"), true);
    assert.equal(setConfig({ projectDir: dir, key: "not-a-key", value: "x" }).ok, false);
    assert.equal(setConfig({ projectDir: dir, key: "depth", value: { bad: true } }).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("diagnostics include trust/model metadata without secrets", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-cfgdiag-"));
  try {
    const d = configDiagnostics({ projectDir: dir, harness: "pig", env: { API_KEY: "sk-secret-123456789" } });
    assert.equal(d.ok, true);
    assert.equal(d.secretsIncluded, false);
    assert.equal(d.product, "PiG");
    assert.match(JSON.stringify(d), /PiG/);
    assert.ok(!JSON.stringify(d).includes("sk-secret"));
    assert.ok(trustGuidance().savedDecisions.includes("trust.json"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("onboarding guidance yields init/trust/doctor steps and model note", () => {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-onboard-"));
  try {
    const fresh = onboardingGuidance({ projectDir: dir, harness: "pig" });
    assert.equal(fresh.initialized, false);
    assert.ok(fresh.nextCommands.some((c) => c.includes("bin/aidlc init")));
    assert.ok(fresh.nextCommands.some((c) => /trust\/--approve|--approve/i.test(c)));
    assert.ok(fresh.nextCommands.some((c) => c.includes("--doctor")));
    initProject({ projectDir: dir, harness: "pig" });
    const after = onboardingGuidance({ projectDir: dir, harness: "pig" });
    assert.equal(after.initialized, true);
    assert.match(after.modelPolicyNote, /PiG/);
    assert.match(after.trustNote, /trust/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
