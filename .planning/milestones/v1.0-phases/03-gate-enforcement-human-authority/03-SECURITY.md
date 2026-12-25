---
phase: "03"
slug: "03-gate-enforcement-human-authority"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 03 — Security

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
| T-03-01 | Tampering | Guard refusal verdict mapping | high | mitigate | Map only exit-code-2/refusal guard results to blocking verdict; if any member refuses block; tests assert violating calls cannot pass and all members evaluated (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-02 | Injection | Guard subprocess invocation | high | mitigate | Spawn guard hooks with argv array no shell; pass JSON via stdin; validate tool name/input shape before invocation (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-03 | Repudiation | Omitted/advisory guards | high | mitigate | Registry + `assertNoAdvisoryOnlyGuards`; docs/GATE-GAPS.md documents each seam; tests reject advisory-only registration (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-SC | Supply Chain | Core guard scripts; Continuation hook reuse; Reuse of message-store/hook semantics; Core rule-delivery/gate semantics reuse | high | mitigate | Execute only vendored pinned core hook scripts; compatibility manifest drift check remains green; Reuse vendored pinned core continue-workflow logic; no edits to gate semantics; manifest check remains green; Reuse vendored core message store and record-human-turn semantics; no new authority-minting shortcuts; manifest stays current; Align with vendored core deliver-stage-rules and directive/state gate semantics; compatibility manifest check stays green (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-04 | Denial of Service | Continuation recursion loop | high | mitigate | Enforce interactive 2 / autonomous 8 caps on stop counter; tests assert cap blocks further continuation (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-05 | Spoofing | Aborted/fabricated settled trigger | high | mitigate | Check `aborted` true first; after abort clear/ignore just like abort interrupts continuation; tests assert abort never continues (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-06 | Tampering | Unknown/diagnostic directive fail-open | medium | mitigate | Fail-open only for unknown directive kinds/diagnostic failures; never fabricate block or routing; tests assert safe allow (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-07 | Spoofing | Approval authority from model text | high | mitigate | Approval requires message id matching recorded human turn + HUMAN_TURN audit row; tests reject fabricated/absent/host-generated approvals (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-08 | Tampering | Message record/fingerprint validation | high | mitigate | Validate id shape, stored message content/fingerprint and HUMAN_TURN linkage; reject mismatched/stale ids; tests cover mismatch (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-09 | Repudiation | Command-only/host/unattended turns | medium | mitigate | Classify command-only as command, ignore host-generated, suppress unattended; tests assert classifications/audit fields (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-10 | Tampering | Rule delivery completeness/proof | high | mitigate | Deterministic digest over ordered rules+knowledge; delivery record tied to session/stage; `ensureRulesBeforeStage` fails closed if missing/unrecorded (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-11 | Spoofing | Gate approval bypass via pattern validation | high | mitigate | Validation requires recorded approval via `validateApproval`/`requireRecordedApproval`; tests reject fabricated/absent approvals for gate patterns (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |
| T-03-12 | Tampering | Gate choice rewriting/order mismatch | medium | mitigate | Expected choice sets compared without rewriting directive; tests assert labels/order preserved (verified at ASVS L1 via tests/tool-call-guards.test.mjs, tests/guard-gaps.test.mjs, tests/continuation.test.mjs, tests/human-turn.test.mjs, tests/approval-validation.test.mjs, tests/rule-delivery.test.mjs, tests/gate-patterns.test.mjs) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*

---

## Accepted Risks Log

No accepted risks.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-25 | 13 | 13 | 0 | inline security audit (gsd-security-auditor role dispatch unavailable) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-25
