# Retrospective

## Milestone: v1.0 — AI-DLC for Pi and PiG

**Shipped:** 2026-12-25
**Phases:** 6 | **Plans:** 24

### What Was Built
- Vendored upstream core 2.12.0 with Node compatibility shim and golden differential harness.
- Deterministic engine/conductor, full stage/scope/agent definitions, workspace/artifacts, audit-first state, sensors, rules, resume/compaction.
- Blocking guards, settled-run continuation, human-turn approval authority, rule delivery and gate patterns.
- Child-session execution modes, reviewer isolation, Construction Units/checkpoints/Plan Approval, swarm batches.
- Bootstrap CLI/in-session init, `/aidlc` flags, doctor/config/onboarding, packaging/trust/status, composer, auxiliary skills, plugins, team/multi-repo/worktrees.
- Fidelity E2E suite (172 tests), divergence log, re-vendor procedure.

### What Worked
- Pinned snapshot + machine-readable compatibility manifest kept vendoring and re-vendor explicit.
- Contract-first tests (golden fixtures, blocking verdicts, approval rejection, receipts) gave deterministic evidence across phases.
- Thin adapters over core definitions and shared workspace/state helpers avoided duplicating semantics.

### What Was Inefficient
- Role dispatch (researcher/planner/executor/verifier/integration-checker) failed with child error throughout, forcing inline fallbacks and re-documentation each phase.
- Earlier phase verification digests became stale after later shared-file edits (`extensions/index.ts`, manifests), requiring override closeout at milestone close.
- Security audits (`/gsd:secure-phase`) were never run, accumulating SECURITY.md warnings.

### Patterns Established
- Compat shim + manifest + golden differential fixtures for Node runtime fidelity.
- Parent-written dispatch/completion receipts and construction-based isolation for delegated child sessions.
- Approvals always validated against recorded human-turn message records/fingerprints.
- Phase docs carry verification digests; docs/DIVERGENCE-LOG records every harness-forced adaptation.

### Key Lessons
- Snapshot vendoring needs deterministic compile-data and manifest drift checks from day one.
- Gate/authority tests must assert refusal and rejection, not just happy-path routing.
- Shared index/adapters changing in later phases will stale earlier verification digests; plan final re-verification or accept documented override.

### Cost Observations
- Model mix: inherit orchestrator model (100%)
- Sessions: 1 continuous planning/execution session
- Notable: inline fallback increased orchestrator context and work, but kept 172/172 automated evidence green.

## Cross-Milestone Trends

| Milestone | Phases | Plans | Tests | Status |
|-----------|--------|-------|-------|--------|
| v1.0 | 6 | 24 | 172 | shipped (tech-debt noted) |
