---
phase: "4"
slug: "execution-modes-construction"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-25"
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | `package.json` test script |
| **Quick run command** | `node --test tests/dispatcher.test.mjs tests/execution-modes.test.mjs` |
| **Full suite command** | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` |
| **Estimated runtime** | ~20–60 seconds |

---

## Sampling Rate

- **After every task commit:** Run the task's targeted test file plus `node --test tests/extension.test.mjs`
- **After every plan wave:** Run full `node --test` suite under Node without Bun
- **Before `/gsd:verify-work`:** Full suite green plus `node core/tools/aidlc-graph.ts compile --check`
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 04-01 | 1 | EXEC-01, EXEC-02 | T-04-01 | Inline stage context includes persona/knowledge/rules; child dispatch creates session with synthesized brief/rules and on-disk receipt; depth budget enforced | integration | `node --test tests/dispatcher.test.mjs tests/execution-modes.test.mjs` | ❌ W0 | ⬜ pending |
| 04-02-01 | 04-02 | 2 | EXEC-03 | T-04-02 | Reviewer isolation by construction (allowlist/cwd/worktree) and dispatch/completion ordering on disk; delegated briefs carry rule proof | integration | `node --test tests/reviewer-isolation.test.mjs tests/delegated-rules.test.mjs` | ❌ W0 | ⬜ pending |
| 04-03-01 | 04-03 | 2 | EXEC-04 | T-04-03 | Construction Units run unit-major/stage-major with per-Unit Plan Approval, checkpoints, halt-and-ask, walking-skeleton stance | integration | `node --test tests/construction-units.test.mjs tests/construction-checkpoints.test.mjs` | ❌ W0 | ⬜ pending |
| 04-04-01 | 04-04 | 3 | EXEC-05 | T-04-04 | Swarm runs dependency-ready Units in batches with depth budget, batch checkpoints, receipts, failure handling | integration | `node --test tests/swarm-batches.test.mjs tests/swarm-failures.test.mjs` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/dispatcher.test.mjs`, `tests/execution-modes.test.mjs`
- [ ] `tests/reviewer-isolation.test.mjs`, `tests/delegated-rules.test.mjs`
- [ ] `tests/construction-units.test.mjs`, `tests/construction-checkpoints.test.mjs`
- [ ] `tests/swarm-batches.test.mjs`, `tests/swarm-failures.test.mjs`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` host child-session dispatch/isolation | EXEC-02, EXEC-03 | Local `pi` is symlink to `pig`; no distinct native `pi` binary | On host with real `pi`, dispatch a subagent/reviewer child session and verify brief/rules/isolation/receipts |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
