# AI-DLC for Pi and PiG

## What This Is

A TypeScript/Node extension that brings the full AWS AI-DLC (AI-Driven Development Life Cycle) workflow to the `pi` and `pig` agentic coding harnesses. It reproduces the latest `awslabs/aidlc-workflows` methodology faithfully — the same prescriptive phases, stages, artifacts, approval gates, rules, and resumable on-disk state — adapted only where the harness cannot express the original behaviour.

## Core Value

Running `/aidlc <request>` in `pi` or `pig` drives the complete AI-DLC lifecycle (5 phases, 33 stages, 14 agents, 11 workflow profiles) with faithful artifacts written to disk, deterministic approval gates enforced, and the ability to resume across sessions.

## Current State

**Shipped:** v1.0 (2026-12-25) — all 6 phases and 38 v1 requirements complete; 24 plans executed; 172/172 Node tests passing; upstream re-vendor procedure documented and checked.
**Tech stack:** TypeScript/Node ≥ 22.13 extension (pi in-process / pig isolated Node subprocess), vendored upstream core 2.12.0, Node built-in test runner, Bun dev/CI golden reference only.
**Known debt/caveats:** `/gsd:secure-phase` audits not run (SECURITY.md missing warnings); native-pi validation manual-only because local `pi` symlinks to `pig`; role dispatch unavailable in this environment (inline execution documented in STATE.md).

## Requirements

### Validated

- ✓ All 38 v1 requirements (CORE-01..04, ENGN-01..10, GATE-01..06, EXEC-01..05, BOOT-01..04, HARN-01..04, ADVN-01..03, QUAL-01..02) — v1.0

### Active

(None — v1.0 shipped all defined requirements; define next milestone with /gsd:new-milestone)

- [ ] User can install the extension as a `pi`/`pig` resource (Package/extension) and bootstrap a project with a harness-native command (`pi aidlc init` in pi, `pig aidlc init` in pig) that writes the AI-DLC runtime tree, configuration, and state layout into a repo.
- [ ] User can invoke `/aidlc <request>` (or `$aidlc` where the harness requires it) to start an AI-DLC workflow, matching the upstream entry point.
- [ ] The extension reproduces AI-DLC 2.12.x faithfully: 5 phases (Initialization, Ideation, Inception, Construction, Operation), 33 stages, 14 agents (11 domain experts, 2 reviewers, composer), 11 workflow profiles/scopes, rules, sensors, knowledge layers, and the audit trail.
- [ ] The deterministic orchestrator/engine from upstream `core/` is reused and drives stage transitions by emitting typed directives that the conductor executes.
- [ ] Approval gates are enforced deterministically, not by prompt convention alone: pre-tool guards (state-transition, plan-approval, reviewer-scope, review-freeze), turn-end continuation, and artifact/state validation are wired to the harness's blocking/tool-call and lifecycle seams.
- [ ] Required artifacts for each stage are written to disk in the AI-DLC project/workspace layout, with the state machine, audit shards, and workflow state maintained across sessions so work can be resumed later.
- [ ] Subagent, pipeline, and mob stages that upstream dispatches to harness subagents work on `pi`/`pig` via the available child-session mechanism (nested sessions up to depth 8) with equivalent isolation and rule delivery; any gap is documented as a harness adaptation.
- [ ] `/aidlc --doctor` (and onboarding/config lifecycle as feasible) diagnoses the installed project tree and environment for both harnesses.
- [ ] Works on both `pi` and `pig` from one TypeScript/Node codebase, sharing the Pi-compatible extension API with small harness-specific adapters where events, layout, or CLI naming differ.
- [ ] Source of truth is the `awslabs/aidlc-workflows` source code; documentation is used only for verification/clarification, and code wins in case of contradiction.

### Out of Scope

- Porting to other agentic coding harnesses (Claude Code, Codex, Cursor, Kiro, opencode, Copilot, OMP) — the focus is `pi` and `pig` only.
- Clean-room reimplementation of the AI-DLC engine — upstream MIT-licensed `core/` is reused.
- Inventing a new methodology or changing AI-DLC stage names, artifacts, or gate semantics — pragmatic adaptation only where the harness genuinely cannot express original behaviour.

## Context

- `awslabs/aidlc-workflows` (v2.12.0, MIT) is built as "one core, many harnesses": a harness-neutral TypeScript `core/` (engine, stages, agents, scopes, rules, sensors, knowledge, hooks, conductor skill) plus thin `harness/<name>/` surfaces (manifest, hook adapter, emitted commands/skills/agents). The engine (`core/tools/aidlc-orchestrate.ts`) owns routing and emits typed directives; the conductor (`skills/aidlc/SKILL.md`) forwards them; hooks enforce guards and continuation.
- `pi` extensions are TypeScript modules. `pig` extensions are subprocess extensions supporting Go/Rust/Python/Lisp and Node through a Pi-compatible TypeScript runtime ("one Pi-compatible default export", isolated Node process). A TypeScript extension using Pi's canonical API is the common surface for both.
- Pig capabilities relevant to the port: extension `tool_call` handlers (permission gates) for pre-tool blocking, `turn_end`, `session_start`/`session_shutdown`, compaction events, extension commands/skills, nested child sessions (depth ≤ 8) for delegated work, UI status/widgets, and project trust rules.
- Pig does not have a native Task/subagent tool; upstream's subagent/pipeline/mob stages need an adaptation built on child sessions.
- There is no official AI-DLC extension for `pi` or `pig` today.
- Upstream per-harness installs write a harness directory (`.claude/`, `.codex/`, `.aidlc/` …) plus a workspace `aidlc/` tree; bootstrap here follows pi/pig conventions.

## Constraints

- **Tech stack**: TypeScript/Node extension (Node ≥ 22.13 on pig) reusing upstream `core/`; single codebase targeting both `pi` and `pig`.
- **Fidelity**: Prescriptive AI-DLC stage names, artifacts, gates, and approval rules must match upstream; divergences allowed only for harness limitations and must be documented.
- **Source of truth**: Upstream source code is supreme; docs only for clarification.
- **License**: Upstream is MIT — reuse permitted; attribution/license handling required.
- **Targets**: `pi` and `pig` only.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Reuse upstream `core/` rather than clean-room reimplementation | Maximizes fidelity and reduces effort; upstream is MIT-licensed | ✓ Good — v1.0 |
| TypeScript/Node extension targeting both `pi` and `pig` | Pi extensions are TS; pig supports Node via Pi-compatible runtime; upstream core is TS | ✓ Good — v1.0 |
| Engine-driven orchestration with prompt conductor | Faithful reproduction of deterministic stages, gates, state machine, and audit trail | ✓ Good — v1.0 |
| Harness-native bootstrap: `pi aidlc init` / `pig aidlc init` | Matches each harness's CLI convention | ✓ Good — v1.0 |
| Invocation via `/aidlc <request>` (mirroring Codex) | Consistent with upstream harness entry point | ✓ Good — v1.0 |
| Subagent stages adapted to pig/pi child sessions | Harnesses lack upstream's Task subagent tool; child sessions are the available equivalent | ✓ Good — v1.0 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-25 after v1.0 milestone*
