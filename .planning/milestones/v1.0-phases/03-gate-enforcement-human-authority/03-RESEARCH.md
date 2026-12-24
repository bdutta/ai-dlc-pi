---
phase: 03
slug: gate-enforcement-human-authority
researched: 2026-12-25
confidence: high
---

# Phase 3 Research: Gate Enforcement & Human Authority

## Objective

Enforce AI-DLC's flow-altering guards deterministically at the Pi/PiG host seams, drive continuation
from settled runs, mint approval authority only from real host prompt events, deliver stage rules to
executing contexts, and verify upstream gate patterns.

## Current Baseline (Phase 1 + Phase 2)

| Fact | Evidence |
|------|----------|
| Extension factory exists and registers `aidlc` command, smoke tool, and session lifecycle hooks on Pi-compatible host; PiG isolated Node subprocess validates/registers | `extensions/index.ts`, `tests/extension.test.mjs`, `tests/pi-load.test.mjs` |
| Conductor adapter runs engine `next`/`report`, validates directives, forwards verbatim | `extensions/adapters/conductor.ts`, `tests/conductor-loop.test.mjs` |
| State/audit/workspace/artifact adapters exist, including audit-first mutation and lock protection | `extensions/adapters/state.ts`, `extensions/adapters/workspace.ts`, `extensions/adapters/artifacts.ts` |
| Rules, sensors and gate plumbing adapters exist (org/team/project/phase rules, knowledge layers, 6 sensors) | `extensions/adapters/rules.ts`, `extensions/adapters/sensors.ts`, `extensions/adapters/gates.ts` |
| All core hook tools are imported/run under Node via the Bun→Node shim; no `bun:` imports remain | Phase 1–2 verification, `tests/node-runtime.test.mjs` |
| PiG docs: `tool_call` handlers are permission gates and flow through all tool calls including MCP; `agent_settled` is the settled-run event with `aborted`; `turn_end` is per-turn and not sufficient for continuation; Node extensions run in isolated subprocess | PiG docs bundle `extensions.md`, `events.md`, `extension-api.md`, `json.md`, `mcp.md`, `divergences.md` |
| Upstream hook logic exists in core: state-transition, plan-approval, reviewer-scope, review-freeze guards; continue-workflow; record-human-turn; deliver-stage-rules | `core/hooks/aidlc-*-guard.ts`, `aidlc-reviewer-scope.ts`, `aidlc-review-freeze.ts`, `aidlc-continue-workflow.ts`, `aidlc-record-human-turn.ts`, `aidlc-deliver-stage-rules.ts` |
| Workflow state/workspace adapters can create/resolve intent records and audit shards for live refusal tests | `extensions/adapters/workspace.ts`, `extensions/adapters/state.ts`, `tests/state-machine.test.mjs` |
| Local `pi` binary is a symlink to `pig`; native-pi in-process event-seam validation remains a documented manual check | Phase 1/2 validation notes |

## Upstream Hook Surfaces to Map

### Pre-tool guards (GATE-01/GATE-02)
- `core/hooks/aidlc-state-transition-guard.ts` — refuses delegated lifecycle/routing commands (exit 2 + stderr); also runtime integrity trust boundary.
- `core/hooks/aidlc-plan-approval-guard.ts` — blocks edits/dispatch while Code Generation plan approval is pending/unapproved; pure exports include `evaluatePlanApprovalDispatch`, `blockReason`, `gatherApprovalEvidence`, `gatherUnitEvidence`, `mutationBlockReason`.
- `core/hooks/aidlc-reviewer-scope.ts` — reviewer isolation: `evaluateReviewerScope`, `parseDispatchRecord`, `blockReason`, `startsBelow`; blocks reviewer reads/writes outside its scope.
- `core/hooks/aidlc-review-freeze.ts` — `judgeFreeze`, `blockReason`, `reviewFreezeRecoveryGuidance`; prevents mutating a reviewed artifact while its review is final.
- All guard members must evaluate even after one refuses (no first-refusal-wins). A host seam that can only advise must omit the guard and document the gap (GATE-02); never ship advisory-only guard pretending enforcement.
- Adapter seam: Pi/PiG `pi.on("tool_call", handler)` receives tool name/input and returns a blocking verdict; adapter translates host event into upstream Claude-shaped hook input (`tool_name`, `tool_input`, `cwd`, `session_id`, `tool_use_id`), invokes all guard evaluators/hook scripts (spawn Node with JSON stdin or import pure evaluators), aggregates all refusals, and returns the host block verdict + reason. Live refusal tests must prove a write/edit/shell call is blocked while plan approval or review freeze applies.

### Settled-run continuation (GATE-03)
- `core/hooks/aidlc-continue-workflow.ts` reads Claude Stop-hook payload (`stop_hook_active`, `transcript_path`, `session_id`), runs engine `next`, honors carve-outs (awaiting-approval/revising gates, conversational stops, background subagent entries, autonomy-choice offers, `AIDLC_UNATTENDED`, unknown directive kinds fail-open) and recursion caps (`stop_hook_active`, interactive default 2 / autonomous Construction 8).
- Host seam: Pi/PiG `agent_settled` carries `aborted`; `agent_end` may precede retries/queued work and `turn_end` is per-turn. Continuation must run only on settled, non-aborted runs, map host event to Stop-hook payload, and honor caps/carve-outs.

### Human-turn / approval authority (GATE-04)
- `core/hooks/aidlc-record-human-turn.ts` mints `HUMAN_TURN` + message records (`sessions/messages/<id>.json`, gate words) from host prompt payloads, classifying typed vs host-generated, command-only (`Reply: command`) vs reply, unattended/swarm suppression; authority-bearing hook only runs through authenticated internal dispatch (`--internal-aidlc-record-human-turn` + token).
- Engine validates approval `--message <id>` + fingerprints; LLM-fabricated message IDs/approval text must be rejected. Approval requires a recorded human turn/message record.

### Stage rules delivery (GATE-05)
- `core/hooks/aidlc-deliver-stage-rules.ts` exports `augmentDispatchRules`, `dispatchHookOutput`, `run`; delivers stage rules to dispatch briefs/inline context and records ledger. Phase 2 `extensions/adapters/rules.ts` resolves layers and tracks delivery; Phase 3 must deliver into executing context and delegated briefs before stage execution (not prompt convention), with tests proving delivery.

### Gate patterns (GATE-06)
- Upstream gate patterns from FEATURES/PITFALLS research: 2-option gate (Construction/Operation), conditional approve-and-add (Ideation/Inception), final-stage gate 4.7, build-and-test loop-back; each requires recorded human approval. Use engine directive/gate state from core `aidlc-orchestrate.ts`, `aidlc-state.ts`, `aidlc-directive.ts` and Phase 2 `gates.ts` adapter; verify directive options/order and approval validation chain reject unrecorded/fabricated approvals.

## Recommended Plan Decomposition (4 plans per roadmap)

1. **03-01 — Consolidated blocking tool-call guard handler and guard-member evaluation semantics**
   - `extensions/adapters/guards.ts`: translate host `tool_call` event to upstream hook input; invoke all four guards (pure evaluators where practical / core hook scripts otherwise) collecting all refusals; return blocking verdict or allow; guard omission/gap registry for non-hard-blockable seams.
   - Tests: `tests/tool-call-guards.test.mjs` (live refusal while plan approval pending, reviewer scope violation, review freeze mutation; all members evaluated), `tests/guard-gaps.test.mjs` (documented gaps, no advisory-only registration).
   - Requirements: GATE-01, GATE-02.

2. **03-02 — Settled-run continuation hook with carve-outs and recursion caps**
   - `extensions/adapters/continuation.ts`: subscribe to `agent_settled` (not turn_end/agent_end), ignore `aborted`, map to Stop payload, evaluate core continue-workflow logic/script, honor carve-outs and recursion caps (2 interactive / 8 autonomous construction), fail-open unknown directives.
   - Tests: `tests/continuation.test.mjs` (settled-only, abort suppression, awaiting-approval carve-out, recursion cap, background/autonomy carve-out, fail-open).
   - Requirements: GATE-03.

3. **03-03 — Human-turn/message-record minting and approval validation chain**
   - `extensions/adapters/human-turn.ts` (mint message records from host prompt events via core record-human-turn logic/script; classify command-only/reply/host/unattended) and `extensions/adapters/approval.ts` (validate `--message` id/fingerprint against recorded human turn; reject fabricated/absent/mismatched approval).
   - Tests: `tests/human-turn.test.mjs` (mint/shape/classifications/suppression), `tests/approval-validation.test.mjs` (recorded approval accepted, missing/mismatched/LLM-fabricated rejected).
   - Requirements: GATE-04.

4. **03-04 — Rule delivery to executing contexts and gate-pattern verification tests**
   - `extensions/adapters/rule-delivery.ts` (inline stage context + delegated brief injection using Phase 2 rules adapter and core deliver-stage-rules semantics; ledger delivery proof) and `extensions/adapters/gate-patterns.ts` (gate pattern classification/validation helpers over directives/gate state).
   - Tests: `tests/rule-delivery.test.mjs` (rules delivered before inline/delegated stage execution; ledger/held state), `tests/gate-patterns.test.mjs` (2-option, approve-and-add, final-stage 4.7, build-and-test loop-back directives/choices and recorded-approval requirement).
   - Requirements: GATE-05, GATE-06.

## Validation Architecture

| Layer | Command | Proves |
|-------|---------|--------|
| Full Node suite | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` | All prior + Phase 3 tests pass without Bun |
| Tool-call guards | `node --test tests/tool-call-guards.test.mjs tests/guard-gaps.test.mjs` | Live blocking verdicts for plan approval/review freeze/reviewer scope/state transition; all members evaluated; gap policy |
| Continuation | `node --test tests/continuation.test.mjs` | Settled-run-only continuation, abort/carve-out/cap handling |
| Human authority | `node --test tests/human-turn.test.mjs tests/approval-validation.test.mjs` | Message record minting + approval fingerprint validation, fabricated approval rejection |
| Rule delivery + gate patterns | `node --test tests/rule-delivery.test.mjs tests/gate-patterns.test.mjs` | Rules delivered to inline/delegated contexts; all gate patterns behave as specified |
| Harness load | `node --test tests/extension.test.mjs tests/pi-load.test.mjs` | Factory still loads on Pi-compatible host surface and PiG isolated subprocess |

Every GATE-01..GATE-06 requirement maps to automated tests above; tests create temp workspaces/state/audit fixtures and clean up.

## Risks / Pitfalls

- **Advisory-only gates are forbidden**: if a host seam cannot hard-block, omit the guard and document the gap in a divergence/gap record rather than registering a logging handler.
- **`turn_end` vs `agent_settled`**: never drive continuation from `turn_end`/`agent_end`; PiG emits `agent_end` before retries and queued work.
- **Host event shape differences**: adapter should accept host payload variants and normalize to upstream hook payload; test both fake host and PiG subprocess registration.
- **Human authority mutation**: never mint approval from model text; message record must come from real host prompt event and engine validation must check id/fingerprint.
- **Rules delivery must precede execution** and be recorded; delegated brief must include rules text/sources, not rely on convention.
- **Local `pi` symlink to `pig`**: in-process Pi event tests use fake host; PiG subprocess validate/load tested live; native-pi manual check documented.

## Sources

- Phase 1/2 deliverables and verification reports.
- Core hooks/tools: `core/hooks/aidlc-state-transition-guard.ts`, `aidlc-plan-approval-guard.ts`, `aidlc-reviewer-scope.ts`, `aidlc-review-freeze.ts`, `aidlc-continue-workflow.ts`, `aidlc-record-human-turn.ts`, `aidlc-deliver-stage-rules.ts`, `core/tools/aidlc-message-store.ts`, `aidlc-orchestrate.ts`, `aidlc-state.ts`, `aidlc-directive.ts`.
- PiG docs bundle `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/` (`extensions.md`, `events.md`, `extension-api.md`, `json.md`, `rpc.md`, `mcp.md`).
- Upstream `/tmp/aidlc-workflows/harness/claude/skills/aidlc/SKILL.md`, conductor/persona docs.
