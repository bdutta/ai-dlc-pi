---
phase: "04"
slug: "04-execution-modes-construction"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 04 — Security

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
| T-04-01 | Tampering | Child session dispatch/completion receipts | high | mitigate | Parent writes SUBAGENT_DISPATCHED before spawn and SUBAGENT_COMPLETED after observed result; never trust child self-report; tests assert ordering (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-02 | Denial of Service | Recursive child session nesting | high | mitigate | Explicit depth budget capped below host max 8; tests reject over-budget/over-cap nesting (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-03 | Tampering | Brief synthesis/rules omission | medium | mitigate | Brief is built from directive + prepareDelegatedBrief with digest proof; missing rules fail closed; tests assert brief rules presence (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-SC | Supply Chain | Host child-session primitive/adapter; Reviewer scope rules reuse; Core checkpoint semantics reuse; Core DAG/swarm checkpoint reuse | high | mitigate | Use host-provided pi/pig child-session API only, injected in tests; no shell or external command spawning for child sessions; Use vendored core ReviewerDispatch shape/evaluator and host child-session API; no ad-hoc path bypass; Reuse vendored core checkpoint/unit/dag/state semantics; no invented stage names or gate bypasses; Reuse vendored core `parseBoltDag` and swarm-checkpoint semantics; no invented batching rules (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-04 | Elevation of Privilege | Reviewer sibling-unit access | high | mitigate | Isolation by construction: restricted tool allowlist + cwd/worktree scoped to unit; `assertReviewerIsolation` and tests reject sibling access (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-05 | Spoofing | Child self-reported completion | high | mitigate | Parent records SUBAGENT_DISPATCHED before spawn and SUBAGENT_COMPLETED only after observed child result; tests assert ordering and reject self-report (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-06 | Tampering | Delegated brief rule omission | medium | mitigate | Every delegated brief goes through prepareDelegatedBrief with rule digest proof; spawn fails closed when proof missing (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-07 | Spoofing | Per-Unit Plan Approval | high | mitigate | Approval requires recorded human turn via `validateApproval`; tests reject missing/fabricated approval (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-08 | Repudiation | Checkpoint failure handling | high | mitigate | Failing verification yields halt-and-ask and never auto-advances; tests assert no mutation/advance (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-09 | Tampering | Walking-skeleton gate classification | medium | mitigate | Deterministic prose classification + explicit report structure; tests cover on/off/scope-dependent and unresolved gate (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-10 | Tampering | Swarm dependency ordering | high | mitigate | Compute batches from parsed DAG; tests reject cycle/dependent-before-prerequisite and dispatch ordering (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-11 | Denial of Service | Swarm concurrency/nesting | high | mitigate | Bound parallel dispatch and child depth budget; serial fallback when exhausted; tests assert limits (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |
| T-04-12 | Repudiation | Failed Unit completion/sibling corruption | medium | mitigate | Parent records failure/completion receipts; failed Unit never marked complete, dependents blocked, sibling receipts preserved; tests assert (verified at ASVS L1 via tests/execution-modes.test.mjs, tests/dispatcher.test.mjs, tests/reviewer-isolation.test.mjs, tests/delegated-rules.test.mjs, tests/construction-units.test.mjs, tests/construction-checkpoints.test.mjs, tests/swarm-batches.test.mjs, tests/swarm-failures.test.mjs) | closed |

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
