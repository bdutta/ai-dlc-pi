import type { HarnessManifest } from "../../harness/manifest-type.ts";

export interface QuestionOption { label: string; value?: string; description?: string }
export interface Question { question: string; options: Array<string | QuestionOption>; multiSelect?: boolean; requiredLabels?: string[] }
export interface QuestionLimits { maxOptions: number; maxLabelChars: number; maxQuestionChars: number; maxMessageBytes: number }

export function limitsForHarness(harnessOrManifest: string | HarnessManifest = "pi"): QuestionLimits {
  const m = typeof harnessOrManifest === "string" ? { questionOptions: 5, directiveMaxBytes: 28000 } : harnessOrManifest;
  return { maxOptions: Math.min(m.questionOptions ?? 5, 5), maxLabelChars: 200, maxQuestionChars: 2000, maxMessageBytes: m.directiveMaxBytes ?? 28000 };
}

export function validateQuestion(q: Question, limits: QuestionLimits): string[] {
  const errors: string[] = [];
  if (!q || typeof q.question !== "string" || q.question.trim() === "") errors.push("question text is required");
  if (typeof q?.question === "string" && q.question.length > limits.maxQuestionChars) errors.push(`question exceeds ${limits.maxQuestionChars} chars`);
  if (!Array.isArray(q?.options) || q.options.length === 0) errors.push("question requires at least one option");
  if (Array.isArray(q?.options) && q.options.length > limits.maxOptions) errors.push(`question has ${q.options.length} options; max is ${limits.maxOptions}`);
  return errors;
}

export function normalizeQuestion(q: Question, limits: QuestionLimits) {
  const warnings: string[] = [];
  const errors = validateQuestion(q, limits);
  if (errors.some((e) => !e.includes("options; max"))) return { ok: false, errors, warnings, question: null };
  if (errors.length > 0) return { ok: false, errors, warnings, question: null };
  const opts = q.options.map((o) => typeof o === "string" ? { label: o } : { ...o });
  const normalized = opts.map((o) => {
    let label = String(o.label ?? "");
    if (label.length > limits.maxLabelChars) { label = label.slice(0, limits.maxLabelChars - 1) + "…"; warnings.push("option label truncated to limit"); }
    return { ...o, label };
  });
  const question = q.question.length > limits.maxQuestionChars ? q.question.slice(0, limits.maxQuestionChars - 1) + "…" : q.question;
  if (question !== q.question) warnings.push("question truncated to limit");
  return { ok: true, errors: [], warnings, question: { question, options: normalized, multiSelect: Boolean(q.multiSelect) } };
}

export function renderStructuredQuestion(q: Question, limits: QuestionLimits) {
  const n = normalizeQuestion(q, limits);
  if (!n.ok) return { ok: false, errors: n.errors, payload: null };
  return { ok: true, warnings: n.warnings, payload: { question: n.question.question, options: n.question.options.map((o, i) => ({ label: o.label, value: (o as any).value ?? o.label, description: (o as any).description, letter: String.fromCharCode(65 + i) })), multiSelect: n.question.multiSelect } };
}

export function renderNumberedFallback(q: Question, limits: QuestionLimits) {
  const n = normalizeQuestion(q, limits);
  if (!n.ok) return { ok: false, errors: n.errors, text: "" };
  const lines = n.question.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o.label}`);
  return { ok: true, warnings: n.warnings, text: `${n.question.question}\n\n${lines.join("\n")}\nX) Other` };
}
