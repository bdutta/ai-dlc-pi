---
phase: "02"
slug: "02-engine-state-manifests"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 02 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Host ↔ extension ↔ engine | pi/pig host events, tool calls, directives, child sessions | project files, workflow state, tool inputs/commands |
| Extension ↔ vendored core | pinned upstream core snapshot + enumerated shim seams | AI-DLC definitions, state/audit records, artifacts |
| Project filesystem | aidlc workspace, intent records, artifacts, audit shards, worktrees | workflow artifacts, audit trail, config |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-02-01 | Tampering | Conductor directive forwarding | high | mitigate | Validate with core `validateDirective` before forwarding; forward parsed JSON verbatim; tests reject invalid/mutated directives (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-02 | Injection | Engine child process spawn | high | mitigate | Use spawnSync argv array with no shell; tests assert no `shell: true` and exact argv handling (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-03 | Spoofing | Harness manifest/name registration | medium | mitigate | Explicit manifest fields and core registration; tests assert `isModelHarness('pi'/'pig')` and manifest lookup (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-SC | Supply Chain | Core config/model-policy edits; Compiled data provenance; Reused core artifact/lock helpers; Audit/state logic reuse; Sensor scripts/manifests | high | mitigate | Limit core edits to harness-name enumerations; record in compatibility manifest and rerun manifest drift check; Compiled from vendored pinned snapshot via upstream compiler; recorded in compatibility manifest and checked in tests; Use vendored pinned core `writeFileAtomic`/artifact helpers unchanged; compatibility manifest remains current; Reuse vendored core `aidlc-audit.ts`/`aidlc-locks.ts` unchanged; compatibility manifest drift check; Execute only vendored core sensor tools/manifests from pinned snapshot; compatibility manifest unchanged/current (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-04 | Tampering | Compiled stage graph/scope grid | high | mitigate | Tests cross-check compiled JSON against source markdown/scope files and `compile --check` exit 0; regenerate canonically rather than hand editing (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-05 | Information Disclosure | Path resolution in definitions adapter | low | accept | Adapter reads only vendored core definition files resolved from `import.meta.url`; no user secrets or arbitrary paths (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-06 | Denial of Service | Invalid/missing compiled data | medium | mitigate | Loaders fail fast with clear errors; tests assert counts and required fields (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-07 | Path Traversal | Artifact read/write path resolution | high | mitigate | Resolve under intent record root and reject absolute/`..` escaping paths; tests cover traversal attempts (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-08 | Tampering | Artifact content validation | medium | mitigate | Validate required H2 headings and required files; tests assert missing sections/files fail closed (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-09 | Tampering | Workspace cursor initialization | low | accept | `ensureWorkspaceTree` never overwrites existing cursors; only creates defaults when absent; tests assert idempotence (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-10 | Tampering | Audit/state write ordering | high | mitigate | Audit append inside lock before state mutation; mutation aborted if audit fails; tests assert ordering (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-11 | Race Condition | Concurrent lock acquisition/writes | high | mitigate | Use core audit locks with owner stamps/stale handling; tests exercise contention and no lost audit rows (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-12 | Spoofing | Resumed session position/duplicate audit | medium | mitigate | Re-derive state from disk only, no module-global durable state; compaction SESSION_COMPACTED idempotence check tested (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-13 | Injection | Sensor tool invocation | high | mitigate | Spawn sensor tools with argv arrays and resolved repo/core paths, no shell; validate sensor ids against loaded manifests before execution (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-14 | Tampering | Gate findings/choice payload | high | mitigate | Build gate payloads from directive fields verbatim; tests assert choice/order preservation and findings attached without rewriting routing (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |
| T-02-15 | Spoofing | Rules/knowledge delivery provenance | medium | mitigate | Resolve layers in deterministic upstream order from vendored/workspace memory and knowledge dirs; tests assert org/team/project/phase/knowledge layers present (verified at ASVS L1 via tests/conductor-loop.test.mjs, tests/directive-contract.test.mjs, tests/harness-manifests.test.mjs, tests/stage-graph.test.mjs, tests/definitions.test.mjs, tests/workspace-layout.test.mjs, tests/artifacts.test.mjs, tests/state-machine.test.mjs, tests/audit-locks.test.mjs, tests/resume-compaction.test.mjs, tests/rules-delivery.test.mjs, tests/sensors.test.mjs, tests/gate-ritual.test.mjs) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-02-01 | T-02-05 | Adapter reads only vendored core definition files resolved from `import.meta.url`; no user secrets or arbitrary paths | security audit (ASVS L1) | 2026-12-25 |
| R-02-02 | T-02-09 | `ensureWorkspaceTree` never overwrites existing cursors; only creates defaults when absent; tests assert idempotence | security audit (ASVS L1) | 2026-12-25 |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-25 | 16 | 16 | 0 | inline security audit (gsd-security-auditor role dispatch unavailable) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-25
