---
phase: "2"
slug: "engine-state-manifests"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-24"
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | `package.json` test script (existing from Phase 1) |
| **Quick run command** | `node --test tests/conductor-loop.test.mjs tests/directive-contract.test.mjs tests/harness-manifests.test.mjs` |
| **Full suite command** | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` |
| **Estimated runtime** | ~15–45 seconds |

---

## Sampling Rate

- **After every task commit:** Run the task's targeted test file plus `node --test tests/extension.test.mjs`
- **After every plan wave:** Run full `node --test` suite under Node without Bun
- **Before `/gsd:verify-work`:** Full suite green plus `node core/tools/aidlc-graph.ts compile --check` passes
- **Max feedback latency:** 45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 02-01-01 | 02-01 | 1 | ENGN-01, ENGN-02 | T-02-01 | Engine invoked with argv array, directive validated before verbatim forwarding, report called after step | integration | `node --test tests/conductor-loop.test.mjs tests/directive-contract.test.mjs` | ❌ W0 | ⬜ pending |
| 02-01-02 | 02-01 | 1 | ENGN-01, ENGN-02 | T-02-02 | Harness manifests + pi/pig registration resolve without shell injection | unit | `node --test tests/harness-manifests.test.mjs` | ❌ W0 | ⬜ pending |
| 02-02-01 | 02-02 | 2 | ENGN-03 | T-02-03 | All 5 phases/33 stages/11 scopes/14 agents/14 knowledge layers resolve from compiled data; compile check passes | unit | `node --test tests/stage-graph.test.mjs tests/definitions.test.mjs` | ❌ W0 | ⬜ pending |
| 02-03-01 | 02-03 | 2 | ENGN-04 | T-02-04 | Workspace runtime tree layout and artifact write/validation behave deterministically | integration | `node --test tests/workspace-layout.test.mjs tests/artifacts.test.mjs` | ❌ W0 | ⬜ pending |
| 02-04-01 | 02-04 | 3 | ENGN-05, ENGN-07 | T-02-05 | Audit rows persist before state mutation; locks reject concurrent corruption | integration | `node --test tests/state-machine.test.mjs tests/audit-locks.test.mjs` | ❌ W0 | ⬜ pending |
| 02-04-02 | 02-04 | 3 | ENGN-05, ENGN-06 | T-02-06 | Fresh-session resume yields identical routing; compaction re-derives state without duplicate audit rows | integration | `node --test tests/resume-compaction.test.mjs` | ❌ W0 | ⬜ pending |
| 02-05-01 | 02-05 | 4 | ENGN-08, ENGN-09 | T-02-07 | All 6 sensors and rules/knowledge layers resolve and deliver per stage; gate ritual plumbing works | integration | `node --test tests/rules-delivery.test.mjs tests/sensors.test.mjs tests/gate-ritual.test.mjs` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/conductor-loop.test.mjs`, `tests/directive-contract.test.mjs`, `tests/harness-manifests.test.mjs`
- [ ] `tests/stage-graph.test.mjs`, `tests/definitions.test.mjs`
- [ ] `tests/workspace-layout.test.mjs`, `tests/artifacts.test.mjs`
- [ ] `tests/state-machine.test.mjs`, `tests/audit-locks.test.mjs`, `tests/resume-compaction.test.mjs`
- [ ] `tests/rules-delivery.test.mjs`, `tests/sensors.test.mjs`, `tests/gate-ritual.test.mjs`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` host loads conductor adapter/command in-process | ENGN-02 | Local `pi` is symlink to `pig`; no distinct native `pi` binary available | On host with native `pi`, install package and run conductor smoke/loop; record result |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 45s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
