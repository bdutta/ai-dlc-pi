import test from "node:test";
import assert from "node:assert/strict";
import { resolveGateState, presentGate, sensorGateFindings } from "../extensions/adapters/gates.ts";

test("resolveGateState preserves directive gate choices and options", () => {
  const directive = {
    kind: "run-stage",
    stage: "requirements-analysis",
    gate: true,
    choices: [{ label: "Approve" }, { label: "Request Changes" }],
  };
  const state = resolveGateState({ directive });
  assert.equal(state.applicable, true);
  assert.equal(state.stage, "requirements-analysis");
  assert.equal(state.gate, true);
  assert.deepEqual(state.options, [{ label: "Approve" }, { label: "Request Changes" }]);
  assert.equal(state.blocking, true);
  assert.equal(directive.choices[0].label, "Approve");
});

test("presentGate includes sensor findings without rewriting routing choices", () => {
  const directive = { kind: "run-stage", stage: "requirements-analysis", gate: true, options: ["Yes", "No"] };
  const findings = [{ id: "required-sections", pass: false, findings: 1, message: "missing ## Details" }];
  const gate = presentGate({ directive, sensorResults: findings });
  assert.deepEqual(gate.options, [{ label: "Yes" }, { label: "No" }]);
  assert.equal(gate.blocking, true);
  assert.match(gate.findings, /required-sections: missing ## Details/);
  assert.equal(sensorGateFindings(findings), "- required-sections: missing ## Details");
});

test("gate false and clean sensors yield non-blocking payload", () => {
  const directive = { kind: "run-stage", stage: "workspace-scaffold", gate: false, choices: [] };
  const gate = presentGate({ directive, sensorResults: [] });
  assert.equal(gate.applicable, false);
  assert.equal(gate.blocking, false);
  assert.equal(gate.findings, "");
});

test("unresolved gate sentinel remains non-applicable boolean parse but blocking", () => {
  const gate = resolveGateState({ directive: { kind: "run-stage", stage: "code-generation", gate: "unresolved" } });
  assert.equal(gate.gate, "unresolved");
  assert.equal(gate.blocking, true);
});
