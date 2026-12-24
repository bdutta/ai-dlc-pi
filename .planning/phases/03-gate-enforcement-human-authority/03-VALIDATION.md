---
phase: "3"
slug: "gate-enforcement-human-authority"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-25"
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | `package.json` test script |
| **Quick run command** | `node --test tests/tool-call-guards.test.mjs tests/guard-gaps.test.mjs` |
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
| 03-01-01 | 03-01 | 1 | GATE-01 | T-03-01 | Violating plan-approval/review-freeze/reviewer-scope/state-transition tool calls receive blocking verdict; all guard members run | integration | `node --test tests/tool-call-guards.test.mjs` | ❌ W0 | ⬜ pending |
| 03-01-02 | 03-01 | 1 | GATE-02 | T-03-02 | Guards that cannot hard-block are omitted and gaps documented; no advisory-only registration | unit | `node --test tests/guard-gaps.test.mjs` | ❌ W0 | ⬜ pending |
| 03-02-01 | 03-02 | 2 | GATE-03 | T-03-03 | Continuation fires only on settled non-aborted runs and honors carve-outs and recursion caps | integration | `node --test tests/continuation.test.mjs` | ❌ W0 | ⬜ pending |
| 03-03-01 | 03-03 | 2 | GATE-04 | T-03-04 | Host prompt events mint upstream message records; engine validation accepts recorded approval and rejects fabricated/stale approvals | integration | `node --test tests/human-turn.test.mjs tests/approval-validation.test.mjs` | ❌ W0 | ⬜ pending |
| 03-04-01 | 03-04 | 3 | GATE-05 | T-03-05 | Stage rules delivered into inline/delegated executing contexts before stage execution with delivery proof | integration | `node --test tests/rule-delivery.test.mjs` | ❌ W0 | ⬜ pending |
| 03-04-02 | 03-04 | 3 | GATE-06 | T-03-06 | All gate patterns (2-option, approve-and-add, final-stage, build-and-test loop-back) match upstream choices and require recorded human approval | integration | `node --test tests/gate-patterns.test.mjs` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/tool-call-guards.test.mjs`, `tests/guard-gaps.test.mjs`
- [ ] `tests/continuation.test.mjs`
- [ ] `tests/human-turn.test.mjs`, `tests/approval-validation.test.mjs`
- [ ] `tests/rule-delivery.test.mjs`, `tests/gate-patterns.test.mjs`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` host in-process tool_call blocking/event seam | GATE-01, GATE-03, GATE-04 | Local `pi` is symlink to `pig`; no distinct native `pi` binary | On host with real `pi`, install package and trigger violating edit during plan approval; verify blocked; trigger settled run; verify continuation |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
