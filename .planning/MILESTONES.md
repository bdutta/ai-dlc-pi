# Milestones

## v1.0 AI-DLC for Pi and PiG (Shipped: 2026-12-25)

**Phases completed:** 6 phases, 24 plans, 0 tasks
**Closeout type:** override_closeout (stale earlier-phase verification digests due later cross-phase shared-file edits; phase 6 verification + audit current with 172/172 tests passing)
**Known verification overrides:** 0 newly acknowledged, 0 carried forward; unavailable role dispatches (executor/verifier/integration-checker) executed inline and recorded in STATE.md

**Key accomplishments:**
- Vendored pinned upstream `core/` 2.12.0 @ `3ddf616` with MIT-0 attribution and a Bun→Node shim proven against Bun golden fixtures
- Deterministic engine/conductor, 5 phases/33 stages/11 scopes/14 agents/14 knowledge layers, artifacts, audit-first locks, resume/compaction
- Deterministic blocking gate enforcement (tool_call guards, settled-run continuation, human-turn approval authority, rule delivery, gate patterns)
- Child-session execution modes (inline/subagent/pipeline/mob), reviewer isolation, Construction Units/checkpoints/Plan Approval, swarm batches
- Native bootstrap/CLI/doctor/config/onboarding/packaging/trust/status + composer, five auxiliary skills, plugins, team/multi-repo/worktrees
- End-to-end fidelity suite (172 tests), divergence log (D-01–D-11), and documented/exercised upstream re-vendor procedure

---

_For current project status, see .planning/ROADMAP.md_
