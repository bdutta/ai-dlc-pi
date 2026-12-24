---
phase: "1"
slug: "core-vendoring-node-runtime"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-24"
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node:test` + `node:assert`) |
| **Config file** | none — Wave 0 adds `tests/` and `package.json` test scripts |
| **Quick run command** | `node --test tests/compat-static.test.mjs tests/extension.test.mjs` |
| **Full suite command** | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` |
| **Estimated runtime** | ~10–30 seconds (excluding optional Bun golden regeneration) |

---

## Sampling Rate

- **After every task commit:** Run `node --test tests/compat-static.test.mjs tests/extension.test.mjs` (plus any newly added test file)
- **After every plan wave:** Run full `node --test` suite under Node without Bun available
- **Before `/gsd:verify-work`:** Full suite must be green and golden fixtures must match
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 01-01-01 | 01-01 | 1 | CORE-01 | T-01-01 | Snapshot pinned, license/attribution preserved, no semantic edits | static | `node --test tests/vendor.test.mjs` | ✅ | ✅ green |
| 01-01-02 | 01-01 | 1 | CORE-02 | T-01-02 | Every `Bun.*`/`bun:*`/shebang/`import.meta.main` site catalogued in compat manifest | static | `node --test tests/compat-static.test.mjs` | ✅ | ✅ green |
| 01-02-01 | 01-02 | 2 | CORE-02 | T-01-03 | Central Node shim implements enumerated Bun APIs without Bun present | unit | `node --test tests/compat/shim.test.mjs` | ✅ | ✅ green |
| 01-02-02 | 01-02 | 2 | CORE-03 | T-01-04 | Golden differential fixtures for markdown/locks/usage/directives match Bun reference | differential | `node --test tests/differential/golden.test.mjs` | ✅ | ✅ green |
| 01-02-03 | 01-02 | 2 | CORE-02 | T-01-05 | Ported engine/tools invoke under Node with no Bun and no `bun:` imports | integration | `node --test tests/node-runtime.test.mjs` | ✅ | ✅ green |
| 01-03-01 | 01-03 | 3 | HARN-01 | T-01-06 | Single extension factory registers command/tool/events via Pi canonical API | smoke | `node --test tests/extension.test.mjs` | ✅ | ✅ green |
| 01-03-02 | 01-03 | 3 | HARN-01 | T-01-07 | Package declares explicit pi/pig members and loads/validates on pig subprocess path | integration | `node --test tests/extension.test.mjs` (pig load subtest) | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `tests/vendor.test.mjs` — snapshot pin/license/attribution assertions
- [x] `tests/compat-static.test.mjs` — scans vendored `core/` for unshimmed `Bun.*`/`bun:*` sites and validates manifest coverage
- [x] `tests/compat/shim.test.mjs` — unit tests for each shim API
- [x] `tests/differential/golden.test.mjs` + committed fixtures — Bun-vs-Node golden equivalence
- [x] `tests/node-runtime.test.mjs` — Node-without-Bun invocation checks
- [x] `tests/extension.test.mjs` — factory smoke + PiG load validation
- [x] `package.json` test script and `engines.node >= 22.13`

*If none: "Existing infrastructure covers all phase requirements."*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native `pi` binary loads extension in-process | HARN-01 | Local `pi` is a symlink to `pig`; no distinct native pi binary in this environment | On a host with real `pi`, install package and run smoke command (`/aidlc smoke`), confirm registration; record result in verification notes |

*If none: "All phase behaviors have automated verification."*

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-24
