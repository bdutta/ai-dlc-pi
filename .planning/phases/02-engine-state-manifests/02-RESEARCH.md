---
phase: 02
slug: engine-state-manifests
researched: 2026-12-24
confidence: high
---

# Phase 2 Research: Engine, State & Manifests

## Objective

Make the deterministic engine, conductor loop, full stage/scope/agent definitions, artifact
writing/validation, audit/locks/state, sensors, rules/knowledge delivery, and disk-only
cross-session resume work end-to-end under Node in the dual-harness extension.

## Current Baseline (from Phase 1)

| Fact | Evidence |
|------|----------|
| Node can execute the vendored engine: `node core/tools/aidlc-orchestrate.ts next --project-dir <empty>` exits 0 and emits a typed print directive matching the Bun golden fixture | `tests/differential/golden.test.mjs`, `tests/fixtures/golden/directives.json` |
| Bun API compatibility shim + local named `Bun` import works across vendored core | `compat/bun-shim.ts`, `core-compat-manifest.json`, `tests/node-runtime.test.mjs` |
| Compiled data exists: `core/tools/data/stage-graph.json` has **33 stages** across 5 phases; `scope-grid.json` has **11 scopes** | node inspection of compiled JSON |
| Definitions exist: `core/agents/` = 14 personas, `core/scopes/` = 11 scope files, `core/sensors/` = 6 sensors, `core/knowledge/` = 14 agent knowledge dirs + `aidlc-shared` | directory counts |
| Extension scaffold exists: shared Pi-compatible factory registers `aidlc` command/tool/hook; PiG isolated Node subprocess validate passes | `tests/extension.test.mjs`, `tests/pi-load.test.mjs` |
| Core engine CLI verbs: `next`, `continue`, `report`, `park`, plus `team-board`/`wait` usage; directive contract in `core/tools/aidlc-directive.ts` with `validateDirective()` | `core/tools/aidlc-orchestrate.ts` main dispatch and `aidlc-directive.ts` |
| Conductor mechanism is upstream skill text (`/tmp/aidlc-workflows/harness/claude/skills/aidlc/SKILL.md`) and craft (`core/aidlc-common/conductor.md`); stage graph root and scope grid provide resolution | upstream files inspected |
| Harness registration gaps remain: `ModelHarness` in `core/tools/aidlc-model-policy.ts` lists only claude/codex/copilot/cursor/kiro/kiro-ide/opencode; `pi`/`pig` are not registered yet | source inspection |

## Key Upstream Surfaces to Wire

### Engine + Directive Contract
- `core/tools/aidlc-directive.ts`: `Directive`, `DirectiveKind`, `validateDirective(obj)`; directive kinds include `print`, `error`, `done`, `parked`, `notice`, `ask`, `load-steering`, `run-stage`, `dispatch-subagent`, `invoke-swarm`, `present-gate`, etc.
- `core/tools/aidlc-orchestrate.ts`: main entry `main(argv)`; subcommands `next`, `continue`, `report`, `park`. Output is a single JSON directive on stdout; errors may be JSON on stderr/non-zero. Node execution works for `next` on a fresh project.
- Phase 2 needs a **conductor adapter** in the extension that:
  1. invokes the engine with explicit argv/cwd/env (no shell interpolation),
  2. parses and validates the directive with the frozen contract before forwarding,
  3. forwards the directive payload verbatim to the model/host (no routing reinterpretation),
  4. calls `report --stage ... --result ...` after each stage step and handles the returned directive,
  5. stays host-neutral using harness manifests for harness-specific data (invoke spelling, harness dir, limits).

### Stage Graph, Scope Grid, Agents, Knowledge
- `core/tools/aidlc-graph.ts` exposes `loadGraph()`, `loadScopeGrid()`, `loadProjectGraph(projectDir)`, `resolveRulesForStage()`, `resolveSensorsForStage()`, `loadSensors()`, `topoSort()`, `validateScope()`, `validateGrid()`, `compileStageGraph()`, `stageGraphDrift()`, `loadRules()`, `resolvePlanForScope()`.
- `node core/tools/aidlc-graph.ts compile --check` currently reports `stage-graph.json is out of date` in the repo; Phase 2 must make Node-side compile/check deterministic (regenerate with the Node-runtime-safe path and verify).
- Compiled `stage-graph.json`: 33 stages across `initialization`, `ideation`, `inception`, `construction`, `operation`; `scope-grid.json`: 11 keys (`bugfix`, `classic`, `enterprise`, `express`, `feature`, `infra`, `mvp`, `poc`, `refactor`, `security-patch`, `workshop`) with `stages` maps.
- 14 agent personas in `core/agents/` correspond to 14 `core/knowledge/aidlc-*-agent/` dirs (plus `aidlc-shared`).

### Workspace, Artifacts, State, Audit, Locks
- `core/tools/aidlc-state.ts` has `main(argv)`, `runStateCommand(argv)`, `parkWorkflow`, `guardPreflight`, etc.; state file contract in `core/knowledge/aidlc-shared/state-template.md` (`aidlc-state.md` with `State Version: 8`, stage progress checkboxes `[ ] [-] [?] [R] [x] [S]`).
- `core/tools/aidlc-locks.ts` provides audit-first locks (`withAuditLock`, `acquireAuditLock`, `releaseAuditLock`, `writeFileAtomic`, `auditLockDir`, `detectLeakedLocks`) already tested against Bun fixture in Phase 1.
- `core/tools/aidlc-audit.ts` provides `appendAuditEntry`, `appendAuditEntries`, `appendAuditEntryUnlocked`, `appendAuditEntryAtPathUnlocked`, event/session sets, secret masking.
- `core/tools/aidlc-validate.ts` validates stage outputs against stage files/frontmatter; `aidlc-artifact-resolution.ts` resolves artifact instances/required artifacts; `aidlc-artifact-vocabulary.ts` artifact filename/vocabulary helpers.
- Workspace layout (from architecture research + core runtime paths): `<project>/aidlc/spaces/<space>/intents/<intent>/...` with `aidlc-state.md`, `audit/*.md`, phase/stage artifact dirs; `aidlc/active-space` and per-space `intents/active-intent` cursors.

### Sensors, Rules, Knowledge Delivery
- `core/tools/aidlc-graph.ts`: `loadSensors()` / `resolveSensorsForStage()` and `loadRules()` / `resolveRulesForStage()` map stage bindings.
- `core/tools/aidlc-sensor.ts` + 6 sensor tool scripts (required-sections, traceability, type-check, linter, claim-sources, upstream-coverage).
- Hooks: `core/hooks/aidlc-deliver-stage-rules.ts` (`run`, `augmentDispatchRules`, `dispatchHookOutput`), `core/hooks/aidlc-run-sensors.ts` (`run`), `core/tools/aidlc-rules-held.ts` (`recordRulesLoad`, `noteRulesDelivered`, `chatHoldsRules`), `core/hooks/aidlc-validate-state.ts`, `session-start.ts`, `session-end.ts`, `write-audit-log.ts`.
- Rules layers live under `core/memory/{org,team,project}.md`, `core/memory/phases/*.md`, plus workspace `aidlc/spaces/<space>/memory/` and templates; knowledge dirs under `core/knowledge/`.

## Recommended Plan Decomposition (matches roadmap 5 plans)

1. **02-01 — Wire orchestrator, directive contract, conductor loop, and harness manifests**
   - `extensions/adapters/conductor.ts` (spawn engine `next`/`report` via Node/argv, parse+validate directive, forward verbatim, report outcomes); expose through `extensions/index.ts` (command/helper).
   - Register `pi`/`pig` in core model-policy harness metadata (and any enumerated harness-name switch points) with tests; complete harness manifests with upstream-compatible manifest fields (`harnessDir`, `invoke`, transport).
   - Tests: `tests/conductor-loop.test.mjs`, `tests/directive-contract.test.mjs`, `tests/harness-manifests.test.mjs`.

2. **02-02 — Port stage graph/scope-grid compilation and validate all 33 stages, 11 scopes, 14 agents**
   - `extensions/adapters/definitions.ts` typed loaders for stage graph/scope grid/agents/knowledge layers via `aidlc-graph.ts`/vendored data.
   - Make `node core/tools/aidlc-graph.ts compile --check` deterministic and passing (regenerate compiled data under Node if needed, record in manifest patch list if core data changes).
   - Tests: `tests/stage-graph.test.mjs` asserts 5 phases, 33 stages, 11 scopes, 14 agent personas, 14 knowledge layers + shared, compiled files match source definitions, all stage names/ordering/grid coverage; `tests/definitions.test.mjs` asserts adapter loaders expose all entities.

3. **02-03 — Artifact writing, validation, and workspace runtime tree layout**
   - `extensions/adapters/artifacts.ts` + `extensions/adapters/workspace.ts`: ensure/intialize workspace tree (active-space, intents, record dirs), write artifact atomically (reuse `writeFileAtomic`), validate required artifacts/sections using core resolution/validation, list/lookup artifact paths.
   - Tests: `tests/workspace-layout.test.mjs` creates temp project and asserts `aidlc/spaces/...` tree layout/cursors; `tests/artifacts.test.mjs` writes artifacts, validates required presence/headings, rejects missing/malformed artifacts.

4. **02-04 — State machine, audit-first persistence, locks, and session lifecycle (resume/compaction)**
   - `extensions/adapters/state.ts` + `extensions/adapters/session.ts`: derive state from disk on `session_start`/fresh process; audit-first report wrapper (append audit before state mutation); lock discipline via core locks; compaction/session-replacement re-derivation with `SESSION_COMPACTED` audit record; no module-global durable state.
   - Tests: `tests/state-machine.test.mjs` (state file parse/checkbox states/status transitions), `tests/audit-locks.test.mjs` (audit-before-mutation ordering, lock prevents concurrent corruption, stale lock handling), `tests/resume-compaction.test.mjs` (fresh process resume yields identical `next` routing and no duplicate audit rows; compaction re-derives from disk).

5. **02-05 — Sensors, rules/knowledge delivery, and gate ritual plumbing**
   - `extensions/adapters/rules.ts` + `extensions/adapters/sensors.ts`: resolve stage rules/sensors from graph, deliver rules into stage context / delegated brief (hook adapter seam), run deterministic sensors per stage binding, surface findings at gate; knowledge layer resolution.
   - Tests: `tests/rules-delivery.test.mjs` (all rules layers resolve and are delivered before stage, including org/team/project/phases/learnings; approver/knowledge layers), `tests/sensors.test.mjs` (all 6 sensors resolve per stage bindings; required-sections failure/success behavior; sensor toggles per intent), `tests/gate-ritual.test.mjs` (gate plumbing emits expected directive/gate state).

## Validation Architecture

| Layer | Command | Proves |
|-------|---------|--------|
| Full Node suite | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` | All prior + new Phase 2 tests pass without Bun |
| Engine/conductor | `node --test tests/conductor-loop.test.mjs tests/directive-contract.test.mjs` | Directive typed validation, verbatim forwarding, report-after-step loop |
| Definitions | `node --test tests/stage-graph.test.mjs tests/definitions.test.mjs` and `node core/tools/aidlc-graph.ts compile --check` | 33 stages / 11 scopes / 14 agents+knowledge resolve; compiled graph not stale |
| Workspace/artifacts | `node --test tests/workspace-layout.test.mjs tests/artifacts.test.mjs` | `aidlc/` tree layout, artifact write/validate required sections |
| State/audit/resume | `node --test tests/state-machine.test.mjs tests/audit-locks.test.mjs tests/resume-compaction.test.mjs` | Audit-first ordering, lock corruption prevention, fresh-session resume identical routing/no dup rows, compaction re-derivation |
| Rules/sensors/gates | `node --test tests/rules-delivery.test.mjs tests/sensors.test.mjs tests/gate-ritual.test.mjs` | 6 sensors + rules layers delivered per stage; gate plumbing |
| Harness | `node --test tests/harness-manifests.test.mjs tests/extension.test.mjs tests/pi-load.test.mjs` | pi/pig manifests/registration + package load |

Every Phase 2 requirement (`ENGN-01`..`ENGN-09`) must map to at least one automated test above; test files are created as Wave 0 stubs in each plan and filled by that plan's implementation.

## Risks / Pitfalls

- **Audit-first ordering** must be preserved when wrapping core `appendAuditEntry`/state updates; never mutate `aidlc-state.md` before the audit row succeeds.
- **No durable module-global state**: extension subprocess resets on session replacement/compaction; re-derive from disk in `session_start`/factory context.
- **Compiled graph drift**: `compile --check` currently fails; fix under Node and keep compiled JSON in sync with source stage files.
- **Conductor must not reinterpret routing**: forward the single typed directive JSON verbatim after `validateDirective`; choices/commands executed by host/model only as directive says.
- **Harness registration**: add `pi`/`pig` to core `ModelHarness` lists and ensure manifest fields consistent; keep core edits enumerated in compatibility manifest.

## Sources

- Phase 1 deliverables: `compat/bun-shim.ts`, `core-compat-manifest.json`, `tests/fixtures/golden/*`, `extensions/*`, `harness/*`.
- Vendored core: `core/tools/aidlc-orchestrate.ts`, `aidlc-directive.ts`, `aidlc-state.ts`, `aidlc-locks.ts`, `aidlc-audit.ts`, `aidlc-graph.ts`, `aidlc-artifact-resolution.ts`, `aidlc-artifact-vocabulary.ts`, `aidlc-validate.ts`, `aidlc-sensor.ts`, `aidlc-rules-held.ts`, hooks in `core/hooks/`, compiled data in `core/tools/data/`.
- `.planning/research/ARCHITECTURE.md`, `FEATURES.md`, `PITFALLS.md`.
- Upstream `/tmp/aidlc-workflows/harness/claude/skills/aidlc/SKILL.md`, `core/aidlc-common/conductor.md`, `scripts/manifest-types.ts`.
