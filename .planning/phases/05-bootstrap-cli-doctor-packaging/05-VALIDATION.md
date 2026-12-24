---
phase: "5"
slug: "bootstrap-cli-doctor-packaging"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-25"
---

# Phase 5 — Validation Strategy

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | `package.json` test script |
| **Quick run command** | `node --test tests/bootstrap.test.mjs tests/aidlc-command.test.mjs` |
| **Full suite command** | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` |
| **Estimated runtime** | ~25–70 seconds |

## Sampling Rate
- **After every task commit:** Run targeted test file plus `node --test tests/extension.test.mjs`
- **After every plan wave:** Full `node --test` suite + `pig package validate . --json`
- **Before `/gsd:verify-work`:** Full suite green plus `node core/tools/aidlc-graph.ts compile --check`
- **Max feedback latency:** 70 seconds

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 05-01-01 | 05-01 | 1 | BOOT-01 | T-05-01 | Bootstrap writes runtime tree/config/managed blocks idempotently; CLI/in-session fallback works | integration | `node --test tests/bootstrap.test.mjs tests/cli.test.mjs` | ❌ W0 | ⬜ pending |
| 05-02-01 | 05-02 | 1 | BOOT-02, HARN-03 | T-05-02 | All `/aidlc` flags parse/route; question rendering enforces limits without dropping required choices | integration | `node --test tests/aidlc-command.test.mjs tests/question-rendering.test.mjs` | ❌ W0 | ⬜ pending |
| 05-03-01 | 05-03 | 2 | BOOT-03, BOOT-04 | T-05-03 | Doctor checks install/runtime/trust/config/state/model policy for both harnesses; config/onboarding works | integration | `node --test tests/doctor.test.mjs tests/config-onboarding.test.mjs` | ❌ W0 | ⬜ pending |
| 05-04-01 | 05-04 | 3 | HARN-02, HARN-04 | T-05-04 | Explicit package members validate on both harness paths; trust documented; status shows stage/unit progress | integration | `node --test tests/package-validation.test.mjs tests/status-surface.test.mjs` | ❌ W0 | ⬜ pending |

## Wave 0 Requirements
- [ ] `tests/bootstrap.test.mjs`, `tests/cli.test.mjs`
- [ ] `tests/aidlc-command.test.mjs`, `tests/question-rendering.test.mjs`
- [ ] `tests/doctor.test.mjs`, `tests/config-onboarding.test.mjs`
- [ ] `tests/package-validation.test.mjs`, `tests/status-surface.test.mjs`

## Manual-Only Verifications
| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` package install/CLI `pi aidlc init` | BOOT-01, HARN-02 | Local `pi` symlink to `pig` | On host with real `pi`, install package and run `pi aidlc init` or documented `bin/aidlc init` fallback; validate package |

## Validation Sign-Off
- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 70s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
