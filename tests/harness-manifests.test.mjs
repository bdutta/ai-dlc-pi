import test from "node:test";
import assert from "node:assert/strict";
import { getHarnessManifest, detectHarness } from "../extensions/adapters/host.ts";
import { isModelHarness, HARNESS_PRODUCT_NAMES, sessionSetsAgentModels, modelPolicyAgentsDir } from "../core/tools/aidlc-model-policy.ts";

test("pi and pig manifests declare required fields", () => {
  for (const name of ["pi", "pig"]) {
    const m = getHarnessManifest(name);
    assert.equal(m.name, name);
    assert.ok(m.displayName.length > 0);
    assert.equal(m.harnessDir, name === "pi" ? ".pi" : ".pig");
    assert.equal(m.invoke, "/aidlc");
    assert.equal(m.questionOptions, 5);
    assert.equal(m.directiveMaxBytes, 28000);
    assert.ok(m.hostShell?.env?.length > 0);
  }
  assert.equal(getHarnessManifest("pi").transport, "in-process");
  assert.equal(getHarnessManifest("pig").transport, "isolated-node-subprocess");
});

test("detectHarness uses explicit ctx and env signals", () => {
  assert.equal(detectHarness({}, { harness: "pig" }).name, "pig");
  assert.equal(detectHarness({}, { host: "pi" }).name, "pi");
  assert.equal(detectHarness({ PIG_EXT_SOCKET: "/tmp/s" }).name, "pig");
  assert.equal(detectHarness({ PI_CODING_AGENT_DIR: "/tmp/p" }).name, "pi");
});

test("core model harness registration recognizes pi and pig", () => {
  assert.equal(isModelHarness("pi"), true);
  assert.equal(isModelHarness("pig"), true);
  assert.equal(HARNESS_PRODUCT_NAMES.pi, "Pi");
  assert.equal(HARNESS_PRODUCT_NAMES.pig, "PiG");
  assert.equal(sessionSetsAgentModels("pi"), false);
  assert.equal(modelPolicyAgentsDir("pi", ".pi"), ".pi/agents");
  assert.equal(modelPolicyAgentsDir("pig", ".pig"), ".pig/agents");
  for (const harness of ["claude", "codex", "copilot", "cursor", "kiro", "kiro-ide", "opencode", "pi", "pig"]) {
    assert.equal(isModelHarness(harness), true);
    assert.equal(typeof HARNESS_PRODUCT_NAMES[harness], "string");
  }
});
