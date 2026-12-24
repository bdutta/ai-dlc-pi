---
phase: 04
slug: execution-modes-construction
researched: 2026-12-25
confidence: high
---

# Phase 4 Research: Execution Modes & Construction

## Objective

Execute every AI-DLC stage mode (inline, subagent, pipeline, mob) and Construction workflow (Units,
checkpoints, Plan Approval, walking-skeleton stance, swarm batches) faithfully using Pi/PiG child
sessions with real isolation, rule delivery, on-disk receipts, and bounded nesting depth.

## Current Baseline (Phases 1–3)

| Fact | Evidence |
|------|----------|
| Engine directives carry execution modes and orchestration surfaces | `core/tools/aidlc-directive.ts`: `VALID_MODES = ["inline","subagent","pipeline","mob","agent-team"]`; `RunStageDirective` has `mode`, `lead_agent`, `support_agents`, `inline_context_paths`, `pipeline`, `reviewer`, `wave`; `DispatchSubagentDirective`, `InvokeSwarmDirective`, `PresentGateDirective` |
| Stage rules/knowledge delivery and proof exist | `extensions/adapters/rules.ts`, `rule-delivery.ts`; `tests/rule-delivery.test.mjs` |
| Blocking guards, human-turn approval, gate patterns and continuation exist | Phase 3 adapters/tests; `extensions/adapters/guards.ts`, `approval.ts`, `gate-patterns.ts`, `continuation.ts` |
| Extension factory loads on Pi-compatible host and PiG isolated subprocess | `extensions/index.ts`, `tests/extension.test.mjs`, `tests/pi-load.test.mjs` |
| Pi/PiG child sessions: `ctx.newSession(opts)` / `ctx.fork(entryID, opts)` return `{cancelled}`; PiG D664 supports nested child sessions up to depth 8 | PiG docs bundle `extension-api.md`, `additive-features.md` (`D664`), `divergences.md` |
| Core child/delegation bookkeeping exists: `aidlc-subagent-inflight.ts` (`markSubagentInflight`, `completeSubagentInflight`, `matchSubagentInflight`, TTL, background entries), `aidlc-log.ts` (`SUBAGENT_DISPATCHED`/`SUBAGENT_COMPLETED` audit semantics), `aidlc-reviewer-scope.ts` | source inspection |
| Construction checkpoints and Unit workflow logic exists in core | `core/tools/aidlc-construction-checkpoints.ts` (`constructionCheckpointKind`, `resolveConstructionCheckpoint`, `approvedUnitChanges`, `verifyConstructionCheckpoint`, `checkpointGateStages`, `askConstructionCheckpoint`, `skeletonUnitWalkedAlone`, `waveSettlesUnit`); `aidlc-unit-dag.ts` (`parseBoltDag`, `validateUnitName`, `UnitDependencyEdge`); `aidlc-swarm-checkpoints.ts` (`resolveSwarmCheckpoint`, `askSwarmCheckpoint`, `approveSwarmCheckpoint`, `rejectSwarmCheckpoint`) |
| Construction directive carries unit-major/stage-major iteration, wave/parallelism, checkpoints, walking-skeleton gate sentinel | `core/tools/aidlc-directive.ts` (`wave`, `pipeline`, `gate: "unresolved"` for walking-skeleton stance); `core/tools/aidlc-state.ts` construction iteration/checkpoint fields |

## Key Surfaces to Wire

### Inline stages (EXEC-01)
- `run-stage` / `dispatch-subagent` directives in `inline` mode carry `lead_agent`,
  `support_agents`, `inline_context_paths`, `inline_context_after_check`, knowledge layers and
  protocol modules. Inline execution happens in the conductor session after applying stage rules via
  `ruleDelivery.prepareStageContext` and loading persona/knowledge files (from core agents/knowledge)
  before the stage body; user interaction/questions are rendered by host commands/tools. Adapter must
  expose an inline execution context builder and ensure rules/persona/knowledge are loaded before
  stage work, with no dispatch.

### Child-session dispatch (EXEC-02)
- Pi/PiG `ctx.newSession(opts)` / `ctx.fork(entryID, opts)` are the only child-session primitives
  (no native Task/subagent tool). Depth limit 8 from PiG D664; design depth budget below host max
  (e.g. swarm ≤ 3, mob/pipeline ≤ 4) to leave headroom.
- Upstream modes:
  - `subagent`: stage runs via one child session dispatch of lead agent (hub-and-spoke supports can
    be dispatched too), with synthesized brief + rules + receipt.
  - `pipeline`: 2-link reverse-engineering chain (run-stage carries `pipeline` record/link records;
    downstream link runs after upstream link completion).
  - `mob`: user-stories with lead inline and support agents dispatched.
- Required dispatcher behavior: synthesize brief from directive fields + delivered rules (never model
  memory), record `SUBAGENT_DISPATCHED` before spawn (on disk via audit), spawn child session with
  tool policy/isolation, record completion on child settled/result on disk (never child self-report),
  support retry/fallback when child fails/cancelled, and return receipt to conductor.
- Existing core helpers `markSubagentInflight`/`completeSubagentInflight`/`matchSubagentInflight` and
  audit tool can anchor on-disk receipt/ordering semantics.

### Reviewer isolation & delegated rule delivery (EXEC-03)
- Reviewer dispatch record format in core: `ReviewerDispatch` = `{reviewer, unit, stage, exempt}`;
  `parseDispatchRecord`, `evaluateReviewerScope` enforce sibling-unit isolation. New child-session
  dispatcher must enforce isolation by construction: child session tool allowlist excludes writes/new
  dispatch as required, cwd/worktree scoped to the reviewer's unit, and reviewer dispatch/completion
  ordering recorded on disk before/at completion. Never rely on child self-report.
- Phase 3 rule-delivery adapter (`prepareDelegatedBrief`) already prepends rules + knowledge to brief;
  Phase 4 must integrate this with every delegated child brief and record proof, plus enforce
  reviewer brief has reviewer scope/exempt list and no sibling paths.

### Construction Units & checkpoints (EXEC-04)
- `aidlc-construction-checkpoints.ts` defines checkpoint kinds (`unit`/`skeleton`), policy enabled
  from state, receipt requirements, per-Unit Plan Approval evidence (`gatherUnitEvidence`,
  `approvedUnitChanges`), walking-skeleton stance classification (`skeletonUnitWalkedAlone`),
  checkpoint verification/halt-and-ask (`resolveConstructionCheckpoint`,
  `verifyConstructionCheckpoint`, `askConstructionCheckpoint`, `checkpointGateStages`).
- Core state fields distinguish `Construction Iteration: unit-major|stage-major`, checkpoints
  enabled, construction execution serial/swarm, walking-skeleton stance from practices prose.
- Adapter must plan/execute Construction Units in requested order (unit-major or stage-major), create
  per-Unit Plan Approval state, resolve/verify checkpoints, halt-and-ask on failure (no auto-approve),
  and surface walking-skeleton `gate: "unresolved"` classification (`on`/`off`/`scope-dependent`) via
  engine report path.

### Swarm / parallel Construction (EXEC-05)
- `aidlc-swarm-checkpoints.ts` resolves/asks/approves/rejects batch checkpoints (`batch`, `units`,
  `session`). `aidlc-unit-dag.ts` parses Units and dependency edges (`parseBoltDag`, cycle check).
- Swarm execution must compute dependency-ready Units from the DAG, dispatch each ready Unit via
  child session dispatcher with bounded depth budget, enforce batch checkpoints between batches,
  handle failures (halt-and-ask/retry/fallback) without corrupting other Units, and record batch
  dispatch/completion receipts on disk.

### Core state/conductor integration points
- `extensions/adapters/conductor.ts`: engine `next`/`report` loop.
- `extensions/adapters/state.ts` / `session.ts`: disk state; audit-first mutation; session resume.
- `extensions/adapters/definitions.ts`: stage graph/scope/agent/knowledge resolution.
- `extensions/adapters/guards.ts` / `approval.ts`: enforcement and human approval for per-Unit gates.

## Recommended Plan Decomposition (4 plans per roadmap)

1. **04-01 — Child-session dispatcher with brief synthesis, receipt recording, and depth budget**
   - `extensions/adapters/dispatcher.ts`: child-session adapter (`ctx.newSession`/`fork` wrapper with
     host-injected test hooks), execution-mode router (`inline` context builder vs child-session
     dispatch for `subagent`/`pipeline`/`mob`), brief synthesizer using Phase 3 rule delivery,
     on-disk dispatch/completion receipts, depth budget (default child depth ≤ 4, hard stop below
     host 8), retry/fallback behavior.
   - Tests: `tests/dispatcher.test.mjs` (inline context persona/knowledge/rules, child session create
     with brief/rules/receipts, pipeline 2-link ordering, mob dispatch supports, depth cap rejects
     excess nesting, retry/fallback after failure, completion recorded by parent not self-report),
     `tests/execution-modes.test.mjs` (mode routing across directive modes).
   - Requirements: EXEC-01, EXEC-02.

2. **04-02 — Reviewer isolation by construction and delegated rule delivery**
   - `extensions/adapters/reviewer-dispatch.ts`: reviewer child session launcher enforcing isolation
     by construction (allowlist/cwd/worktree scope, dispatch record `{reviewer, unit, stage, exempt}`),
     uses `prepareDelegatedBrief` rules + reviewer scope instructions, parent records dispatch before
     spawn and completion/result ordering on disk; rejects sibling-unit paths and self-reported
     completion.
   - Tests: `tests/reviewer-isolation.test.mjs` (reviewer child receives scoped cwd/tool allowlist,
     sibling-unit targets blocked/not mounted, dispatch/completion order on disk, reviewer verdict
     recorded only after parent receives completion), `tests/delegated-rules.test.mjs` (every delegated
     child brief includes stage rules/knowledge + delivery proof; missing rules fail closed).
   - Requirements: EXEC-03.

3. **04-03 — Construction Units, checkpoints, Plan Approval, and walking-skeleton handling**
   - `extensions/adapters/construction.ts`: unit ordering planner (unit-major/stage-major), per-Unit
     Plan Approval creation/verification (using Phase 3 approval path), construction checkpoint
     resolution/verification and halt-and-ask behavior, walking-skeleton stance classification and
     reporting.
   - Tests: `tests/construction-units.test.mjs` (unit-major and stage-major order, per-Unit Plan
     Approval gate recorded human approval required, checkpoint accept/reject/verify/halt-and-ask,
     walking-skeleton stance on/off/scope-dependent), `tests/construction-checkpoints.test.mjs`
     (checkpoint policy enabled/disabled, failure halt, no auto-approve).
   - Requirements: EXEC-04.

4. **04-04 — Swarm/parallel Unit execution with batch checkpoints and failure handling**
   - `extensions/adapters/swarm.ts`: dependency-ready Unit scheduler over `aidlc-unit-dag.ts` DAG,
     bounded child-session parallel dispatch via dispatcher (depth budget), swarm batch checkpoints
     (resolve/ask/approve/reject), batch receipts on disk, failure handling (retry/fallback/halt-and-ask),
     serial fallback when depth budget/parallel unavailable.
   - Tests: `tests/swarm-batches.test.mjs` (dependency-ready batches from DAG, parallel child dispatch
     bounded depth, batch checkpoint approve/reject, receipt order), `tests/swarm-failures.test.mjs`
     (failed Unit doesn't corrupt siblings, halt-and-ask on failure, serial fallback).
   - Requirements: EXEC-05.

## Validation Architecture

| Layer | Command | Proves |
|-------|---------|--------|
| Full Node suite | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` | All prior + Phase 4 tests pass without Bun |
| Dispatcher/modes | `node --test tests/dispatcher.test.mjs tests/execution-modes.test.mjs` | Inline framing/dispatch modes, briefs, rules, receipts, depth/retry |
| Reviewer isolation/rules | `node --test tests/reviewer-isolation.test.mjs tests/delegated-rules.test.mjs` | Isolation by construction, dispatch/completion ordering, delegated rule delivery proof |
| Construction/checkpoints | `node --test tests/construction-units.test.mjs tests/construction-checkpoints.test.mjs` | Unit ordering, per-Unit approval, checkpoint/halt-and-ask, walking-skeleton |
| Swarm/batches | `node --test tests/swarm-batches.test.mjs tests/swarm-failures.test.mjs` | Dependency-ready batching, depth budget, batch checkpoints, failure handling |
| Harness load | `node --test tests/extension.test.mjs tests/pi-load.test.mjs` | Factory load/registrations remain valid |

Every EXEC-01..EXEC-05 requirement maps to automated tests above; tests use temp workspaces and fake
Pi-compatible child-session host primitives so no live model/network is needed.

## Risks / Pitfalls

- **Child sessions are not upstream Task/subagents**: parent must synthesize brief and record
  dispatch/completion on disk; never trust child self-report; cap nesting below host max 8.
- **Reviewer isolation by construction**: tool allowlist + cwd/worktree/worktree scope, not per-call
  identity checks; record ordering before spawn and at completion.
- **Pipeline ordering/links**: reverse-engineering 2-link pipeline must honor link record completion
  order and failure fallback.
- **Construction plans/checkpoints**: require recorded human approval for per-Unit Plan Approval;
  halt-and-ask on failure rather than auto-continuing; walking-skeleton stance may arrive as
  `gate: "unresolved"` and must be resolved from team practices prose before reporting stance.
- **Swarm concurrency**: only dispatch dependency-ready Units; batch checkpoints between batches;
  on failure don't corrupt sibling Units; serialize/fallback if depth budget exhausted.
- **Local pi symlink caveat**: child-session tests use fake host `ctx.newSession`/`fork`; PiG package
  validation remains live; native-pi manual check documented.

## Sources

- Phase 1–3 deliverables and verification reports.
- `core/tools/aidlc-directive.ts` (modes, RunStageDirective, DispatchSubagentDirective, InvokeSwarmDirective, pipeline/wave).
- `core/tools/aidlc-construction-checkpoints.ts`, `aidlc-swarm-checkpoints.ts`, `aidlc-unit-dag.ts`, `aidlc-unit.ts`, `aidlc-subagent-inflight.ts`, `aidlc-log.ts`, `aidlc-reviewer-scope.ts`.
- PiG docs bundle `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/` (`extension-api.md` child sessions; `additive-features.md` D664 nested depth 8; `extensions.md`).
- `.planning/research/ARCHITECTURE.md`, `PITFALLS.md` (pitfalls 4 child sessions / reviewer isolation).
