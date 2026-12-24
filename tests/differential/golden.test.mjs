import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { markdown } from "../../compat/markdown.ts";
import * as locks from "../../core/tools/aidlc-locks.ts";
import * as usage from "../../core/tools/aidlc-usage.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = join(ROOT, "tests/fixtures/golden");
const readFixture = (name) => JSON.parse(readFileSync(join(FIX, name), "utf8"));

function normalizeText(text) {
  return String(text)
    .replaceAll(ROOT, "<ROOT>")
    .replaceAll("/tmp/aidlc-golden-lock-fixture", "<LOCK_PROJECT>")
    .replaceAll("/tmp/aidlc-golden-usage-fixture", "<USAGE_PROJECT>");
}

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

test("markdown HTML and callback render match Bun golden fixtures", () => {
  const fixture = readFixture("markdown.json");
  fixture.corpus.forEach((doc, index) => {
    assert.equal(markdown.html(doc, { tasklists: false }), fixture.html[index], `html mismatch at doc ${index}`);
    assert.equal(markdown.render(doc, renderCallbacks, { tasklists: false }), fixture.render[index], `render mismatch at doc ${index}`);
  });
});

test("engine next directive matches Bun golden fixture under Node", () => {
  const fixture = readFixture("directives.json");
  const dir = join(tmpdir(), "aidlc-golden-empty-project");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  try {
    const result = spawnSync(process.execPath, [join(ROOT, "core/tools/aidlc-orchestrate.ts"), "next", "--project-dir", dir], {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, AIDLC_USAGE_TRACKING: "off" },
    });
    assert.equal(result.status, fixture.exitCode);
    assert.equal(normalizeText(result.stdout), fixture.stdout);
    assert.equal(normalizeText(result.stderr), fixture.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("lock identity/stamp/release behavior matches Bun golden fixture", () => {
  const fixture = readFixture("locks.json");
  const project = "/tmp/aidlc-golden-lock-fixture";
  rmSync(project, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  try {
    const identity = normalizeText(locks.auditLockIdentity(project));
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
    const heldAfterRelease = existsSync(lockDir);
    assert.equal(identity, fixture.identity);
    assert.equal(normalizeText(lockDir), fixture.lockDir);
    assert.equal(acquired, fixture.acquired);
    assert.deepEqual(owner, fixture.owner);
    assert.equal(heldAfterRelease, fixture.heldAfterRelease);
  } finally {
    rmSync(project, { recursive: true, force: true });
    const lockDir = locks.auditLockDir(project);
    rmSync(lockDir, { recursive: true, force: true });
  }
});

test("usage ledger fold matches Bun golden fixture", () => {
  const fixture = readFixture("usage.json");
  const project = "/tmp/aidlc-golden-usage-fixture";
  rmSync(project, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  try {
    const transcript = join(project, "transcript.jsonl");
    writeFileSync(transcript, fixture.transcriptRows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    usage.foldTranscriptIntoLedger(project, transcript, "requirements-analysis", "flush-all", {
      sessionKey: "session-fixture", workflowKey: "workflow-fixture",
    });
    const ledgerFile = usage.ledgerPath(project);
    assert.ok(existsSync(ledgerFile), "ledger file written");
    const ledger = JSON.parse(normalizeText(readFileSync(ledgerFile, "utf8")));
    assert.deepEqual(ledger, fixture.ledger);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
