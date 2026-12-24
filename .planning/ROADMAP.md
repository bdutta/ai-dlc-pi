# Roadmap: AI-DLC for Pi and PiG

## Overview

Build a faithful TypeScript/Node port of `awslabs/aidlc-workflows` 2.12.x for the `pi` and `pig` harnesses: vendor upstream `core/` with a Node compatibility layer, bring up the deterministic engine/state/artifacts with cross-session resume, enforce gates at host seams, implement all 33 stages and delegated execution modes, ship harness-native bootstrap/packaging/doctor for both harnesses, and finish advanced parity (composer, auxiliary skills, plugins, team/multi-repo) with a fidelity audit and divergence log.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

- [x] **Phase 1: Core Vendoring & Node Runtime** - Vendor upstream core 2.12.x, build Bun→Node shim, prove equivalence, scaffold one dual-harness extension codebase (completed 2026-12-24)
- [x] **Phase 2: Engine, State & Manifests** - Deterministic orchestrator/conductor, all stages/scopes/agents, artifacts, audit, sensors, rules, cross-session resume (completed 2026-12-25)
- [x] **Phase 3: Gate Enforcement & Human Authority** - Blocking pre-tool guards, settled-run continuation, human-turn records, rules delivery, upstream gate patterns (completed 2026-12-25)
- [x] **Phase 4: Execution Modes & Construction** - Inline/subagent/pipeline/mob via child sessions, reviewer isolation, Units/checkpoints/swarm (completed 2026-12-25)
- [x] **Phase 5: Bootstrap, CLI, Doctor & Packaging** - `pi/pig aidlc init`, `/aidlc` flags, doctor/config/onboarding, install+validation on both harnesses, UI surfaces (completed 2026-12-25)
- [x] **Phase 6: Advanced Parity & Fidelity Audit** - Composer, auxiliary skills, plugins, team/multi-repo, full test suite, divergence log, re-vendor process (completed 2026-12-25)

## Phase Details

### Phase 1: Core Vendoring & Node Runtime
**Goal**: Upstream `core/` runs under Node ≥ 22.13 with proven Bun-equivalent behavior, inside one TypeScript/Node extension codebase usable by both pi and pig.
**Depends on**: Nothing (first phase)
**Requirements**: CORE-01, CORE-02, CORE-03, HARN-01
**Success Criteria** (what must be TRUE):
  1. Vendored 2.12.x `core/` snapshot exists with MIT license/attribution and a recorded commit hash.
  2. Engine and fingerprint-sensitive functions run under Node with no Bun installed, verified by golden/differential tests against a Bun reference.
  3. One extension package loads as a pi extension (in-process) and a pig extension (isolated Node subprocess) with a minimal smoke command.
  4. Bun-only API usage in the vendored tree is fully enumerated and catalogued in a compatibility patch manifest.
**Plans**: 3/3 plans complete

Plans:
**Wave 1**
- [x] 01-01: Vendor upstream core 2.12.x snapshot and catalogue all Bun API call sites

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-02: Implement Bun→Node compatibility shim and golden differential test harness

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-03: Scaffold dual-harness extension package with smoke command

### Phase 2: Engine, State & Manifests
**Goal**: The deterministic engine, conductor, full stage/scope/agent definitions, artifacts, audit, sensors, rules, and disk-only resume work end-to-end under Node.
**Depends on**: Phase 1
**Requirements**: ENGN-01, ENGN-02, ENGN-03, ENGN-04, ENGN-05, ENGN-06, ENGN-07, ENGN-08, ENGN-09
**Success Criteria** (what must be TRUE):
  1. Running the engine emits typed directives and the conductor forwards them verbatim, reporting back after each step.
  2. All 5 phases / 33 stages / 11 profiles / 14 agents and knowledge layers resolve from the compiled scope-grid and stage graph.
  3. A workflow writes required artifacts to the `aidlc/` workspace and survives a fresh session resume with identical routing.
  4. Audit shards record events audit-first, locks prevent concurrent corruption, and all 6 sensors + rules layers are delivered per stage.
  5. Compaction and session replacement re-derive state from disk without losing position or duplicating audit rows.
**Plans**: 5/5 plans complete

Plans:
**Wave 1**
- [x] 02-01: Wire orchestrator, directive contract, conductor loop, and harness manifests (pi/pig)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-02: Port stage graph/scope-grid compilation and validate all 33 stages, 11 scopes, 14 agents
- [x] 02-03: Artifact writing, validation, and workspace runtime tree layout

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-04: State machine, audit-first persistence, locks, and session lifecycle (resume/compaction)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 02-05: Sensors, rules/knowledge delivery, and gate ritual plumbing

### Phase 3: Gate Enforcement & Human Authority
**Goal**: Approval gates and flow-altering guards are deterministically enforced at host seams, with human-turn approval authority minted from real prompt events.
**Depends on**: Phase 2
**Requirements**: GATE-01, GATE-02, GATE-03, GATE-04, GATE-05, GATE-06
**Success Criteria** (what must be TRUE):
  1. Violating write/edit/shell calls are refused while plan approval or review freeze applies (live refusal tests on both harnesses).
  2. Turn-end continuation runs `next` only on settled runs and honors carve-outs, aborts, and recursion caps.
  3. Gate approvals require a recorded human turn/message record; LLM-fabricated approval is rejected.
  4. Any guard that cannot hard-block is omitted with a documented gap, never shipped advisory-only.
  5. All upstream gate patterns (2-option, approve-and-add, final-stage, build-and-test loop-back) behave as specified.
**Plans**: 4/4 plans complete

Plans:
**Wave 1**
- [x] 03-01: Consolidated blocking tool-call guard handler and guard-member evaluation semantics

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-02: Settled-run continuation hook with carve-outs and recursion caps
- [x] 03-03: Human-turn/message-record minting and approval validation chain

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03-04: Rule delivery to executing contexts and gate-pattern verification tests

### Phase 4: Execution Modes & Construction
**Goal**: Every stage execution mode (inline, subagent, pipeline, mob) and Construction workflow (Units, checkpoints, swarm) runs faithfully using child sessions with real isolation and receipts.
**Depends on**: Phase 3
**Requirements**: EXEC-01, EXEC-02, EXEC-03, EXEC-04, EXEC-05
**Success Criteria** (what must be TRUE):
  1. Inline stages execute in the conductor session with persona/knowledge framing and user interaction.
  2. Reverse-engineering pipeline, hub-and-spoke subagent stages, and mob user-stories run via child sessions with briefs, rule delivery, receipts, and retry/fallback.
  3. Reviewer isolation prevents sibling-unit access; dispatch/completion ordering is recorded on disk, never child self-reported.
  4. Construction Units run unit-major and stage-major with checkpoints, per-Unit Plan Approval, and halt-and-ask on failure.
  5. Swarm batches run dependency-ready Units with batch checkpoints and bounded nesting depth.
**Plans**: 4/4 plans complete

Plans:
**Wave 1**
- [x] 04-01: Child-session dispatcher with brief synthesis, receipt recording, and depth budget

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04-02: Reviewer isolation by construction and delegated rule delivery
- [x] 04-03: Construction Units, checkpoints, Plan Approval, and walking-skeleton handling

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04-04: Swarm/parallel Unit execution with batch checkpoints and failure handling

### Phase 5: Bootstrap, CLI, Doctor & Packaging
**Goal**: Users can install the extension on pi and pig and bootstrap/inspect a project natively, with working `/aidlc` flags, diagnostics, and UI status.
**Depends on**: Phase 4
**Requirements**: BOOT-01, BOOT-02, BOOT-03, BOOT-04, HARN-02, HARN-03, HARN-04
**Success Criteria** (what must be TRUE):
  1. `pi aidlc init` and `pig aidlc init` bootstrap a project tree (or documented fallback works) with managed gitignore/gitattributes blocks.
  2. `/aidlc <request>` and all listed flags (status/stage/phase/scope/depth/test-strategy/project-type/resume/help/version/compose) behave as specified.
  3. `/aidlc --doctor` reports install, runtime tree, trust/config, and state version health for both harnesses.
  4. Package installs and validates on both harnesses with explicit member listings and documented trust behavior.
  5. Question rendering respects measured harness limits and status/widgets show stage/unit progress where supported.
**Plans**: 4/4 plans complete

Plans:
**Wave 1**
- [x] 05-01: Bootstrap CLI (`pi aidlc init` / `pig aidlc init`) and in-session fallback
- [x] 05-02: `/aidlc` command surface, flags, and question rendering limits

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 05-03: Doctor, config lifecycle, onboarding, and model policy diagnostics

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 05-04: Packaging, trust validation, and progress/status surfaces

### Phase 6: Advanced Parity & Fidelity Audit
**Goal**: Complete remaining upstream capabilities (composer, auxiliary skills, plugins, team/multi-repo) and prove fidelity with a full test suite and divergence log.
**Depends on**: Phase 5
**Requirements**: ENGN-10, ADVN-01, ADVN-02, ADVN-03, QUAL-01, QUAL-02, CORE-04
**Success Criteria** (what must be TRUE):
  1. `/aidlc compose` proposes scope/depth/test-strategy and records human confirmation.
  2. Auxiliary skills (issue-report, knowledge, outcomes-pack, replay, session-cost) are usable.
  3. Plugin mechanism and team/multi-repo (claims/releases, worktrees, pipeline chains) work on pi/pig.
  4. End-to-end test suite covers parity, guards, resume/compaction, and delegated execution.
  5. Divergence log and re-vendor procedure are complete and exercised against an upstream patch.
**Plans**: 4/4 plans complete

Plans:
**Wave 1**
- [x] 06-01: Composer and auxiliary skills
- [x] 06-02: Plugin mechanism projection

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 06-03: Team/multi-repo support (claims, releases, worktrees)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 06-04: Fidelity test suite, divergence log, and upstream re-vendor procedure

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Core Vendoring & Node Runtime | 3/3 | Complete    | 2026-12-24 |
| 2. Engine, State & Manifests | 5/5 | Complete    | 2026-12-25 |
| 3. Gate Enforcement & Human Authority | 4/4 | Complete    | 2026-12-25 |
| 4. Execution Modes & Construction | 4/4 | Complete    | 2026-12-25 |
| 5. Bootstrap, CLI, Doctor & Packaging | 4/4 | Complete    | 2026-12-25 |
| 6. Advanced Parity & Fidelity Audit | 4/4 | Complete    | 2026-12-25 |
