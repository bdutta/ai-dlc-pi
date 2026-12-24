import test from "node:test";
import assert from "node:assert/strict";
import { getHarnessManifest } from "../extensions/adapters/host.ts";
import { limitsForHarness, validateQuestion, normalizeQuestion, renderStructuredQuestion, renderNumberedFallback } from "../extensions/adapters/questions.ts";

test("question limits resolve from pi/pig manifests", () => {
  assert.equal(limitsForHarness(getHarnessManifest("pi")).maxOptions, 5);
  assert.equal(limitsForHarness(getHarnessManifest("pig")).maxOptions, 5);
  assert.equal(limitsForHarness(getHarnessManifest("pig")).maxMessageBytes, 28000);
});

test("valid question renders structured and numbered without mutating input", () => {
  const q = { question: "Pick one", options: ["Approve", "Request Changes", "Approve and Add"] };
  const before = JSON.stringify(q);
  const limits = limitsForHarness("pi");
  assert.deepEqual(validateQuestion(q, limits), []);
  const s = renderStructuredQuestion(q, limits);
  assert.equal(s.ok, true);
  assert.deepEqual(s.payload.options.map((o) => o.label), ["Approve", "Request Changes", "Approve and Add"]);
  assert.deepEqual(s.payload.options.map((o) => o.letter), ["A", "B", "C"]);
  const n = renderNumberedFallback(q, limits);
  assert.match(n.text, /A\) Approve\nB\) Request Changes/);
  assert.match(n.text, /X\) Other/);
  assert.equal(JSON.stringify(q), before);
});

test("over-limit options, oversized labels/questions and invalid questions enforced", () => {
  const limits = limitsForHarness("pi");
  const tooMany = { question: "Pick", options: ["A", "B", "C", "D", "E", "F"] };
  assert.equal(renderStructuredQuestion(tooMany, limits).ok, false);
  assert.match(renderStructuredQuestion(tooMany, limits).errors.join(" "), /max is 5/);
  const longLabel = { question: "Pick", options: ["x".repeat(250), "ok"] };
  const norm = normalizeQuestion(longLabel, limits);
  assert.equal(norm.ok, true);
  assert.ok(norm.question.options[0].label.length <= limits.maxLabelChars);
  assert.ok(norm.warnings.some((w) => /truncated/.test(w)));
  assert.ok(validateQuestion({ question: "", options: [] }, limits).length >= 2);
  assert.equal(renderStructuredQuestion({ question: "Q", options: [] }, limits).ok, false);
});
