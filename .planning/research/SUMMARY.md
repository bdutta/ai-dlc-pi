# Project Research Summary

**Project:** AI-DLC for Pi and PiG
**Domain:** Agentic coding harness extension (TypeScript/Node) — faithful port of `awslabs/aidlc-workflows` 2.12.x to `pi` and `pig`
**Researched:** 2026-12-24
**Confidence:** HIGH

## Executive Summary

`awslabs/aidlc-workflows` is already a deterministic, engine-driven system: a harness-neutral TypeScript `core/` (stages, agents, scopes, rules, sensors, state machine, audit, orchestrator) plus thin per-harness surfaces (manifest + hook adapter + emitted skills/agents/commands). Building a faithful AI-DLC extension for `pi` and `pig` therefore means porting the harness seam, not rewriting the methodology.

The recommended approach is a single TypeScript/Node extension that vendors upstream `core/` (MIT, pinned 2.12.x), applies a minimal enumerated Bun→Node compatibility patch set, and adds `pi`/`pig` adapters translating host events (`tool_call` blocking gates, `agent_settled` continuation, human-turn records, child-session dispatch) into upstream's hook contract. Bootstrap is harness-native (`pi aidlc init` / `pig aidlc init`) and invocation is `/aidlc <request>`.

The main risks are (1) Bun-only APIs and fingerprint-sensitive markdown/lock internals causing silent drift under Node, (2) gate enforcement degrading to prompt-only prose, (3) child sessions not reproducing upstream subagent bookkeeping/identity, and (4) fidelity drift from editing vendored `core/` instead of adapter seams. Each is mitigated by differential/golden tests, blocking-seam live tests, an explicit dispatch-record layer, and a frozen-core + divergence-log policy.

## Key Findings

### Recommended Stack

See `.planning/research/STACK.md`. One TypeScript/Node codebase runs on both harnesses: pi loads TS in-process; pig runs Node extensions in isolated processes through its Pi-compatible runtime. Node ≥ 22.13 (type stripping). Upstream `core/` is Bun-flavoured (~190 `Bun.*` call sites), so a minimal enumerated Bun→Node shim is required (`child_process`, JSONC/TOML parsers, CommonMark-compatible markdown with golden fingerprint equivalence, mkdir locks replacing `bun:ffi`), with Bun kept dev/CI-only as a differential reference.

**Core technologies:**
- TypeScript/Node ≥ 22.13 extension (Pi-compatible default export) — common runtime for pi and pig
- Vendored `awslabs/aidlc-workflows` `core/` 2.12.x (MIT) — engine, stages, agents, hooks, conductor
- Minimal Bun→Node shim layer — runtime compatibility, fingerprint-equivalent markdown/locks
- Standalone Node bootstrap CLI + harness-native `pi aidlc init` / `pig aidlc init` routing — project runtime tree + config
- `node:test` + golden/differential tests — prove Node equivalence against Bun reference

### Expected Features

See `.planning/research/FEATURES.md`. Fidelity parity with upstream's existing 7 harness ports is the bar.

**Must have (table stakes):**
- Full lifecycle: 5 phases / 33 stages / 14 agents / 11 scopes, conductor + deterministic engine
- Deterministic gate enforcement at host seams (4 PreToolUse guards, Stop continuation, human-turn records)
- On-disk artifacts, state machine, audit shards, cross-session resume
- Rules/knowledge layers, sensors, `/aidlc --doctor`, harness-native bootstrap
- Child-session execution of subagent/pipeline/mob stages

**Should have (competitive):**
- Plugin mechanism, Construction Units/swarm, team/multi-repo support, composer, auxiliary skills
- Status/progress UI surfaces in the harness

**Defer (v2+):**
- Anything not required for full methodology parity; no other-harness ports

### Architecture Approach

See `.planning/research/ARCHITECTURE.md`. Engine-driven, prompt is UX only. Hard boundary: adapters translate host payloads to upstream's Claude-shaped stdin hook contract and never edit stage/gate semantics; `core/` is read-only except enumerated Bun patches and harness-name registrations. Durable state is disk-only (audit before mutation, mkdir locks, re-derived on `session_start`). Child sessions serve as subagent dispatch with parent-written dispatch records and on-disk receipts; reviewer isolation by construction (tool allowlist/cwd/worktree).

**Major components:**
1. Vendored `core/` + Bun→Node shim — methodology, engine, hooks, conductor
2. `pi` / `pig` harness adapters (manifest + event bridge) — blocking tool_call gates, continuation, human turns, child-session dispatch, command/skill surface
3. Bootstrap CLI (`pi aidlc init` / `pig aidlc init`) — writes runtime tree, config, onboarding
4. Packaging/extension wrapper + runtime tree layout — installable Package for both harnesses

### Critical Pitfalls

See `.planning/research/PITFALLS.md`.

1. **Core doesn't run unchanged on Node** — inventory all Bun APIs, shim them, prove fingerprint equivalence (markdown, locks) with golden tests against Bun.
2. **Prompt-only gates** — map flow-altering hooks to real blocking seams; if a guard cannot hard-block, omit and document rather than ship advisory-only.
3. **`agent_end` vs `agent_settled`** — drive continuation from settled runs and preserve upstream carve-outs/recursion caps.
4. **Child sessions are not drop-in subagents** — explicit dispatch-record layer, reviewer isolation by construction, cap depth below host max.
5. **Human-turn/approval authority from prose** — mint message records from host prompt events; never accept LLM-fabricated approvals.
6. **State/resume corruption & compaction resets** — disk-only state, audit-first, per-session state inside factory, re-derive on `session_start`.
7. **Packaging/trust traps** — user-scoped default, explicit member list, validate on both harnesses in CI.

## Implications for Roadmap

Based on research, suggested phase structure:

### Phase 1: Runtime Compatibility, Core Vendoring & Bootstrap
**Rationale:** Everything depends on upstream `core/` running under Node and an installed project tree.
**Delivers:** Vendored core 2.12.x + enumerated Bun→Node shim + golden equivalence tests; harness-native bootstrap skeleton; extension/package scaffold for both harnesses.
**Addresses:** Full lifecycle foundation, bootstrap, doctor skeleton.
**Avoids:** Pitfalls 1, 8, 9.

### Phase 2: Engine, State Machine, Artifacts & Resume
**Rationale:** Deterministic routing and durable state are prerequisites for gates and stages.
**Delivers:** Orchestrator/directive loop, state machine, audit trail, artifacts layout, disk-only resume across sessions/compaction, session hooks.
**Uses:** Vendored engine, shim layer.
**Implements:** Core engine + state component.
**Avoids:** Pitfalls 6, 7.

### Phase 3: Gate Enforcement & Human-Turn Authority
**Rationale:** The fidelity contract's core — approvals and guards must be unbypassable.
**Delivers:** Blocking `tool_call` guards (state-transition, plan-approval, reviewer-scope, review-freeze), turn-end continuation on `agent_settled`, human-turn/message-record minting, rules delivery.
**Avoids:** Pitfalls 2, 3, 5.

### Phase 4: Full Stage/Scope Fidelity & Delegated Execution
**Rationale:** Complete the 33 stages/14 agents/11 scopes and the subagent/pipeline/mob execution modes.
**Delivers:** All stage data/scopes/agents, sensors, knowledge, child-session dispatch layer with receipts, reviewer isolation, composer.
**Avoids:** Pitfall 4.

### Phase 5: Packaging, Trust, Doctor, CLI Lifecycle & Cross-Harness Polish
**Rationale:** Ship-ready installation and diagnostics on both pi and pig.
**Delivers:** Package/extension distribution, `pi aidlc init`/`pig aidlc init`, `/aidlc`, `--doctor`, config/lifecycle surfaces, validation in CI.

### Phase 6: Advanced Parity & Fidelity Audit
**Rationale:** Remaining upstream capabilities after core lifecycle works end-to-end.
**Delivers:** Plugins, Construction Units/swarm, team/multi-repo, auxiliary skills, upgrade/re-vendor process, divergence audit.

### Phase Ordering Rationale

- Runtime compatibility and bootstrap gate everything else.
- State/routing must exist before gates can enforce against it; human-turn records and blocking seams come next.
- Subagent execution modes depend on the engine, guard semantics, and dispatch records.
- Packaging/doctor validate the real install path after core behaviour is correct.
- Advanced parity (plugins/swarm) builds on stable core.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1:** Exact pi/pig CLI-contribution feasibility (`pi aidlc init` / `pig aidlc init`), Node extension loading on pi vs pig, concrete Bun→Node API inventory.
- **Phase 3:** Live blocking semantics of pig `tool_call`/pi equivalent; measured directive byte caps and question-option limits; `agent_settled` behaviour.
- **Phase 4:** Child-session API for dispatch, tool identity/isolation, completion ordering, depth budgeting.

Phases with standard patterns (skip research-phase):
- **Phase 2:** Upstream state machine/audit invariants are fully documented in source.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH (harness choices) / MEDIUM (Bun→Node details) | Verified against local source + PiG docs; CLI contribution & patch set need Phase 1 validation |
| Features | HIGH | Counts/behaviour verified in upstream v2.12.0 source |
| Architecture | HIGH (upstream) / MEDIUM (host seams) | Upstream structure verified; tool_call blocking & child-session semantics need live verification |
| Pitfalls | HIGH | Direct inspection of upstream source/docs and PiG docs |

**Overall confidence:** HIGH

### Gaps to Address

- Exact pi/pig child-session dispatch API and completion ordering: verify live in Phase 4, design dispatch-record layer around findings.
- Whether `pi aidlc init`/`pig aidlc init` CLI contribution is supported or needs fallback: verify in Phase 1.
- Pig `tool_call` hard-block coverage for all four guards: verify live in Phase 3; omit + document if unexpressible.
- Measured `directiveMaxBytes` / option limits for pi and pig: measure in Phase 3.
- Bun→Node markdown fingerprint equivalence: prove with golden fixtures in Phase 1.

## Sources

### Primary (HIGH confidence)
- `awslabs/aidlc-workflows` v2.12.0 source (local clone, commit `3ddf616`) — `core/`, `harness/`, `scripts/package.ts`, `docs/reference/`, `docs/harness-engineering/`
- PiG docs bundle `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/` — `extensions.md`, `extension-api.md`, `events.md`, `commands.md`, `skills.md`, `packages.md`, `piglets.md`, `trust.md`, `divergences.md`, `additive-features.md`

### Secondary (MEDIUM confidence)
- Inferred pi/pig hook-seam mapping and CLI-contribution feasibility (to verify live in Phases 1/3/4)

---
*Research completed: 2026-12-24*
*Ready for roadmap: yes*
