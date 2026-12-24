---
phase: "6"
slug: "advanced-parity-fidelity-audit"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-25"
---
# Phase 6 — Validation Strategy

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | `package.json` test script |
| **Quick run command** | `node --test tests/composer.test.mjs tests/plugin-projection.test.mjs` |
| **Full suite command** | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` |
| **Estimated runtime** | ~30–90 seconds |

## Sampling Rate
- **After every task commit:** Run targeted test file plus `node --test tests/extension.test.mjs`
- **After every plan wave:** Full `node --test` suite + `pig package validate . --json`
- **Before `/gsd:verify-work`:** Full suite green + `node scripts/revendor.mjs --check`
- **Max feedback latency:** 90 seconds

## Per-Task Verification Map
| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 06-01-01 | 06-01 | 1 | ENGN-10, ADVN-01 | T-06-01 | Composer proposes plan and requires recorded human confirmation; 5 auxiliary skills packaged/listed | integration | `node --test tests/composer.test.mjs tests/auxiliary-skills.test.mjs` | ❌ W0 | ⬜ pending |
| 06-02-01 | 06-02 | 1 | ADVN-02 | T-06-02 | Strict-additive plugins scaffold/validate/project for pi/pig; malformed rejected | integration | `node --test tests/plugin-projection.test.mjs` | ❌ W0 | ⬜ pending |
| 06-03-01 | 06-03 | 2 | ADVN-03 | T-06-03 | Claims/releases, home claims, worktrees, multi-repo pipeline chains work | integration | `node --test tests/team-claims.test.mjs tests/multi-repo-worktrees.test.mjs` | ❌ W0 | ⬜ pending |
| 06-04-01 | 06-04 | 3 | QUAL-01, QUAL-02, CORE-04 | T-06-04 | E2E fidelity suite passes; divergence log complete; re-vendor check/patch procedure exercised | integration | `node --test tests/fidelity-e2e.test.mjs tests/revendor.test.mjs` + `node scripts/revendor.mjs --check` | ❌ W0 | ⬜ pending |

## Wave 0 Requirements
- [ ] `tests/composer.test.mjs`, `tests/auxiliary-skills.test.mjs`
- [ ] `tests/plugin-projection.test.mjs`
- [ ] `tests/team-claims.test.mjs`, `tests/multi-repo-worktrees.test.mjs`
- [ ] `tests/fidelity-e2e.test.mjs`, `tests/revendor.test.mjs`

## Manual-Only Verifications
| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` host end-to-end parity and user UAT | QUAL-01 | Local `pi` symlink to `pig`; real user workflow needs host interaction | On host with real `pi`, run `/aidlc` compose/init/doctor/workflow and record parity results |

## Validation Sign-Off
- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
