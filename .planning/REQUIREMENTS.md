# Requirements: AI-DLC for Pi and PiG

**Defined:** 2026-12-24
**Core Value:** Running `/aidlc <request>` in `pi` or `pig` drives the complete AI-DLC lifecycle (5 phases, 33 stages, 14 agents, 11 workflow profiles) with faithful artifacts written to disk, deterministic approval gates enforced, and the ability to resume across sessions.

## v1 Requirements

Requirements for the complete port. Each maps to roadmap phases.

### Core & Runtime

- [x] **CORE-01**: Upstream `awslabs/aidlc-workflows` `core/` 2.12.x is vendored as a pinned, read-only snapshot with MIT license/attribution preserved.
- [x] **CORE-02**: A minimal, enumerated Bun→Node compatibility shim replaces Bun-only APIs (spawn, file I/O, JSONC, TOML, semver, sleep, which, markdown, locks/FFI) so core runs on Node ≥ 22.13 without Bun installed.
- [x] **CORE-03**: Golden/differential tests prove Node output equivalence with the Bun reference for engine directives and fingerprint-sensitive functions (markdown rendering, lock behavior, usage records).
- [x] **CORE-04**: Upstream release re-vendoring is supported via a documented patch-set and divergence log (no hand edits to core prose/semantics).

### Engine & State

- [x] **ENGN-01**: Deterministic orchestrator (`aidlc-orchestrate.ts` next/report/status) runs under Node and emits typed directives consumed by the conductor.
- [x] **ENGN-02**: The conductor loop forwards engine directives verbatim and invokes `report` after each step, without reinterpreting routing.
- [x] **ENGN-03**: All 5 phases / 33 stages / 11 workflow profiles (scopes) / 14 agents / 14 agent knowledge layers are available exactly as upstream (names, order, artifacts, conditional membership from compiled scope-grid).
- [x] **ENGN-04**: Stage artifacts (`produces[]`/`consumes[]`, artifact vocabulary) are written to the upstream `aidlc/` workspace layout and validated for required sections/coverage.
- [x] **ENGN-05**: Durable on-disk state (`aidlc-state.md`, `intents.json`, audit shards) is the sole source of truth; state re-derives from disk on `session_start` and survives session replacement/compaction.
- [x] **ENGN-06**: Resume works across sessions: bare `/aidlc` resumes, open-intent selection, parked workflows, and redo/jump/fresh routes.
- [x] **ENGN-07**: Audit trail records stage/gate/tool events with audit-first atomicity and mkdir-based locks with stale-lock handling.
- [x] **ENGN-08**: All 6 deterministic sensors run per-stage bindings and surface findings at gates; sensors can be toggled per intent.
- [x] **ENGN-09**: Rules/knowledge layers (org/team/project, phases, learnings/practices-discovery) are delivered into stage context and updated at affirmation gates.
- [x] **ENGN-10**: The composer (`/aidlc compose`) analyzes requests and proposes scope/depth/test-strategy with human confirmation.

### Gates & Enforcement

- [x] **GATE-01**: Pre-tool guards (state-transition, plan-approval, reviewer-scope, review-freeze) block violating tool calls via the harness's tool-call seam; all guard members evaluate even after one refuses.
- [x] **GATE-02**: Where a guard cannot hard-block on a harness, it is omitted and the gap documented (never shipped as advisory-only).
- [x] **GATE-03**: Turn-end continuation drives `next` from the settled-run seam and honors upstream carve-outs, abort handling, and recursion caps.
- [x] **GATE-04**: Human-turn/approval authority is minted from host prompt events into the upstream message-record shape; the engine validates message IDs/fingerprints and never accepts LLM-fabricated approvals.
- [x] **GATE-05**: Stage rules are delivered to the executing context before each stage (including delegated briefs), not left to prompt convention.
- [x] **GATE-06**: Approval gates match upstream patterns (2-option, approve-and-add, final-stage gate, build-and-test loop-back) and require recorded human approval.

### Stages & Execution Modes

- [x] **EXEC-01**: Inline stages execute in the conductor session with persona/knowledge framing and user interaction.
- [x] **EXEC-02**: Subagent, pipeline (2-link reverse-engineering), and mob (user stories) stages execute via child sessions with brief synthesis, rule delivery, completion receipts, and retry/fallback behavior.
- [x] **EXEC-03**: Reviewer isolation is enforced by construction (tool allowlist/cwd/worktree) and recorded dispatch/completion ordering matches upstream expectations.
- [x] **EXEC-04**: Construction Units work in unit-major and stage-major order; checkpoints, Plan Approval per Unit, walking-skeleton stance, and halt-and-ask on failure are supported.
- [x] **EXEC-05**: Swarm/parallel Construction runs dependency-ready Units via child sessions with batch checkpoints and depth budgeting.

### Bootstrap, CLI & Diagnostics

- [x] **BOOT-01**: `pi aidlc init` in pi and `pig aidlc init` in pig bootstrap a project: write harness-native runtime tree, `aidlc/` workspace, config, state layout, and managed `.gitignore`/`.gitattributes` blocks (with in-session/standalone CLI fallback if CLI contribution is unsupported).
- [x] **BOOT-02**: `/aidlc <request>` (or `$aidlc` as required) enters the workflow; flags (`--status`, `--stage`, `--phase`, `--scope`, `--depth`, `--test-strategy`, `--project-type`, `--resume`, `--help`, `--version`, `compose`) are supported.
- [x] **BOOT-03**: `/aidlc --doctor` diagnoses the install tree, runtime tree, trust/config, and state version for both harnesses.
- [x] **BOOT-04**: Model policy, config flags, provider/trust diagnostics, and onboarding guidance are available per upstream lifecycle.

### Harness Integration & Packaging

- [x] **HARN-01**: One TypeScript/Node codebase runs as a pi extension (in-process) and a pig extension (isolated Node subprocess via Pi-compatible API), with adapters only for differing events/layout/CLI naming.
- [x] **HARN-02**: The package installs via both harness package flows with explicit member listings and passes validation (`pig install --validate-only`, pi equivalent); project-vs-global trust behavior is documented.
- [x] **HARN-03**: Interactive question rendering and structured asks work on both harnesses; limits (option counts, message sizes) are measured and enforced.
- [x] **HARN-04**: Progress/status surfaces (status line/widgets) show current stage and unit progress where supported.

### Advanced Parity

- [x] **ADVN-01**: Auxiliary skills (issue-report, knowledge, outcomes-pack, replay, session-cost) are available.
- [x] **ADVN-02**: Plugin mechanism (strict-additive plugins: stages/agents/scopes/sensors/contributions) projects and works on pi/pig.
- [x] **ADVN-03**: Team/multi-repo support (claims/releases, home claims, multi-repo pipeline chains, worktrees) works on pi/pig.

### Quality & Verification

- [x] **QUAL-01**: Test suite covers engine differential parity, guard blocking/refusal, resume across fresh sessions, compaction, and delegated execution end-to-end.
- [x] **QUAL-02**: A documented divergence log records every harness-forced adaptation with rationale and verification.

## v2 Requirements

Deferred to future release (post-parity hardening).

### Hardening

- **HARD-01**: Performance optimizations for very large monorepos (cached workspace listings, consolidated guard evaluation tuning).
- **HARD-02**: Additional harness-native UI affordances beyond status surfaces.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Claude Code / Codex / Cursor / Kiro / opencode / Copilot / OMP ports | Upstream already serves them; project targets pi and pig only |
| Clean-room engine rewrite | Loses fidelity and doubles maintenance; reuse upstream MIT core |
| New methodology phases/stages/gates | Fidelity constraint; upstream definitions are authoritative |
| Requiring Bun on end-user machines | Users have Node ≥ 22.13; Bun kept dev/CI only |
| Prompt-only gates / free-form AI-decided workflow | Undermines deterministic methodology |
| Web UI / cloud sync of state | On-disk `aidlc/` workspace is the design; git is sync |
| Plugin marketplace/distribution infrastructure | Not part of upstream; git+semver suffices |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| CORE-01 | Phase 1 | Complete |
| CORE-02 | Phase 1 | Complete |
| CORE-03 | Phase 1 | Complete |
| CORE-04 | Phase 6 | Complete |
| ENGN-01 | Phase 2 | Complete |
| ENGN-02 | Phase 2 | Complete |
| ENGN-03 | Phase 2 | Complete |
| ENGN-04 | Phase 2 | Complete |
| ENGN-05 | Phase 2 | Complete |
| ENGN-06 | Phase 2 | Complete |
| ENGN-07 | Phase 2 | Complete |
| ENGN-08 | Phase 2 | Complete |
| ENGN-09 | Phase 2 | Complete |
| ENGN-10 | Phase 6 | Complete |
| GATE-01 | Phase 3 | Complete |
| GATE-02 | Phase 3 | Complete |
| GATE-03 | Phase 3 | Complete |
| GATE-04 | Phase 3 | Complete |
| GATE-05 | Phase 3 | Complete |
| GATE-06 | Phase 3 | Complete |
| EXEC-01 | Phase 4 | Complete |
| EXEC-02 | Phase 4 | Complete |
| EXEC-03 | Phase 4 | Complete |
| EXEC-04 | Phase 4 | Complete |
| EXEC-05 | Phase 4 | Complete |
| BOOT-01 | Phase 5 | Complete |
| BOOT-02 | Phase 5 | Complete |
| BOOT-03 | Phase 5 | Complete |
| BOOT-04 | Phase 5 | Complete |
| HARN-01 | Phase 1 | Complete |
| HARN-02 | Phase 5 | Complete |
| HARN-03 | Phase 5 | Complete |
| HARN-04 | Phase 5 | Complete |
| ADVN-01 | Phase 6 | Complete |
| ADVN-02 | Phase 6 | Complete |
| ADVN-03 | Phase 6 | Complete |
| QUAL-01 | Phase 6 | Complete |
| QUAL-02 | Phase 6 | Complete |

**Coverage:**
- v1 requirements: 38 total
- Mapped to phases: 38
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-24*
*Last updated: 2026-12-24 after initial definition*
