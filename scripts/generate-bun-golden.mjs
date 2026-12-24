#!/usr/bin/env bun
// Dev/CI-only golden fixture generator for Node-vs-Bun differential tests.
// Run with Bun: `bun scripts/generate-bun-golden.mjs [--check]`
// Committed fixtures allow normal `node --test` runs without Bun installed.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = join(ROOT, "tests/fixtures/golden");
const CHECK = process.argv.includes("--check");

const MARKDOWN_CORPUS = [
  "# Heading One\n\nA paragraph with **bold**, *emphasis*, `inline code`, ~~strike~~, [link](https://example.test \"Title\"), and ![alt](img.png \"ImgTitle\").\n",
  "- alpha\n- beta\n- gamma\n\n1. first\n2. second\n",
  "> A quoted paragraph\n> with two lines.\n",
  "```ts\nconst answer = 42;\nconsole.log(answer);\n```\n",
  "| Name | Value |\n| --- | --- |\n| alpha | 1 |\n| beta | 2 |\n",
  "---\n\n<div>raw block</div>\n",
  "Paragraph with <span>inline html</span> and a hard\nline break.\n",
  "Setext Heading\n===\n\nSub Heading\n---\n\nEnd.\n",
];

const renderCallbacks = {
  heading: (c, m) => `H${m.level}(${c})`,
  paragraph: (c) => `P(${c})`,
  blockquote: (c) => `Q(${c})`,
  list: (c, m) => `L[${m.ordered ? 1 : 0},${m.start ?? ""}](${c})`,
  listItem: (c) => `I(${c})`,
  code: (c, m) => `C[${m.language ?? ""}](${c})`,
  html: (c) => `X(${c})`,
  hr: () => "HR",
  table: (c) => `T(${c})`,
  thead: (c) => `TH(${c})`,
  tbody: (c) => `TB(${c})`,
  tr: (c) => `TR(${c})`,
  th: (c) => `THC(${c})`,
  td: (c) => `TDC(${c})`,
  strong: (c) => `S(${c})`,
  emphasis: (c) => `E(${c})`,
  strikethrough: (c) => `K(${c})`,
  link: (c, m) => `A[${m.href}|${m.title ?? ""}](${c})`,
  image: (c, m) => `G[${m.src}|${m.title ?? ""}](${c})`,
  codespan: (c) => `c(${c})`,
  text: (t) => `"${t}"`,
};

function normalizeText(text) {
  return String(text)
    .replaceAll(ROOT, "<ROOT>")
    .replaceAll("/tmp/aidlc-golden-lock-fixture", "<LOCK_PROJECT>")
    .replaceAll("/tmp/aidlc-golden-usage-fixture", "<USAGE_PROJECT>");
}

function generateMarkdown() {
  const html = {};
  const render = {};
  for (let i = 0; i < MARKDOWN_CORPUS.length; i++) {
    const doc = MARKDOWN_CORPUS[i];
    html[i] = Bun.markdown.html(doc, { tasklists: false });
    render[i] = Bun.markdown.render(doc, renderCallbacks, { tasklists: false });
  }
  return { corpus: MARKDOWN_CORPUS, html, render };
}

function generateDirectives() {
  const dir = join(tmpdir(), "aidlc-golden-empty-project");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const result = spawnSync("bun", [join(ROOT, "core/tools/aidlc-orchestrate.ts"), "next", "--project-dir", dir], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, AIDLC_USAGE_TRACKING: "off" },
  });
  rmSync(dir, { recursive: true, force: true });
  return {
    args: ["next", "--project-dir", "<EMPTY_PROJECT>"],
    exitCode: result.status,
    stdout: normalizeText(result.stdout),
    stderr: normalizeText(result.stderr),
  };
}

async function generateLocks() {
  const project = "/tmp/aidlc-golden-lock-fixture";
  rmSync(project, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  const locks = await import(join(ROOT, "core/tools/aidlc-locks.ts"));
  const identity = locks.auditLockIdentity(project);
  const lockDir = locks.auditLockDir(project);
  const acquired = locks.acquireAuditLock(project, 1, 1);
  let owner = null;
  try {
    const raw = JSON.parse(readFileSync(join(lockDir, "owner.json"), "utf8"));
    owner = {
      pid: typeof raw.pid === "number" ? "<pid>" : raw.pid,
      startedAtMs: typeof raw.startedAtMs === "number" ? "<ms>" : raw.startedAtMs,
      reapLiveOwnerAfterStale: raw.reapLiveOwnerAfterStale,
      hasToken: typeof raw.token === "string",
      processGeneration: raw.processGeneration === undefined ? null : "<generation>",
    };
  } catch {
    owner = null;
  } finally {
    if (acquired) locks.releaseAuditLock(project);
  }
  rmSync(project, { recursive: true, force: true });
  return {
    identity: normalizeText(identity),
    lockDir: normalizeText(lockDir),
    acquired,
    owner,
    heldAfterRelease: existsSync(lockDir),
  };
}

async function generateUsage() {
  const project = "/tmp/aidlc-golden-usage-fixture";
  rmSync(project, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  const transcript = join(project, "transcript.jsonl");
  const rows = [
    {
      type: "assistant", uuid: "u1", timestamp: "2026-01-01T00:00:00.000Z",
      message: { id: "m1", role: "assistant", model: "claude-sonnet-4-5", usage: { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 500 } },
    },
    {
      type: "assistant", uuid: "u2", timestamp: "2026-01-01T00:01:00.000Z",
      message: { id: "m2", role: "assistant", model: "claude-sonnet-4-5", usage: { input_tokens: 500, output_tokens: 100, cache_creation_input_tokens: 100, cache_read_input_tokens: 200 } },
    },
  ];
  writeFileSync(transcript, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const usage = await import(join(ROOT, "core/tools/aidlc-usage.ts"));
  usage.foldTranscriptIntoLedger(project, transcript, "requirements-analysis", "flush-all", {
    sessionKey: "session-fixture", workflowKey: "workflow-fixture",
  });
  const ledgerFile = usage.ledgerPath(project);
  const ledgerRaw = existsSync(ledgerFile) ? readFileSync(ledgerFile, "utf8") : "null";
  const ledger = normalizeText(ledgerRaw);
  rmSync(project, { recursive: true, force: true });
  return {
    transcriptRows: rows,
    ledger: JSON.parse(ledger),
  };
}

const fixtures = {
  [join(FIXTURES, "markdown.json")]: JSON.stringify(generateMarkdown(), null, 2) + "\n",
  [join(FIXTURES, "directives.json")]: JSON.stringify(generateDirectives(), null, 2) + "\n",
  [join(FIXTURES, "locks.json")]: JSON.stringify(await generateLocks(), null, 2) + "\n",
  [join(FIXTURES, "usage.json")]: JSON.stringify(await generateUsage(), null, 2) + "\n",
};

mkdirSync(FIXTURES, { recursive: true });
let drift = false;
for (const [path, content] of Object.entries(fixtures)) {
  if (CHECK) {
    const current = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (current !== content) {
      console.error(`fixture drift: ${path}`);
      drift = true;
    }
  } else {
    writeFileSync(path, content);
    console.log(`wrote ${path}`);
  }
}
if (CHECK) {
  if (drift) process.exit(1);
  console.log("golden fixtures match");
}
