---
phase: 03-gate-enforcement-human-authority
plan: 01
subsystem: gates-guards
tags: [tool-call, guards, plan-approval, review-freeze, reviewer-scope, state-transition]
requires:
  - phase: 02-engine-state-manifests
    provides: state, workspace, definitions, and conductor adapters
provides:
  - Consolidated blocking tool_call guard handler evaluating all four guard members
  - Guard gap registry and documented GATE-GAPS.md enforcing omit-never-advisory policy
affects: [phase-4, phase-5]
actuals:
  tokens: 8000
  tasks: 2
  commits: 1
tech-stack:
  added: []
  patterns:
    - "Host tool_call event translated to upstream hook payload; all guard members evaluated, aggregate refusals"
key-files:
  created:
    - extensions/adapters/guards.ts
    - extensions/adapters/guard-gaps.ts
    - docs/GATE-GAPS.md
    - tests/tool-call-guards.test.mjs
    - tests/guard-gaps.test.mjs
  modified:
    - extensions/index.ts
key-decisions:
  - "Blocking verdict includes block:true/decision:block/reason and never suppresses an earlier refusal"
  - "Guard gap registry rejects advisory-only guard registration"
patterns-established:
  - "Guard member evaluation returns structured GuardResult and aggregates all refusals"
requirements-completed: [GATE-01, GATE-02]
coverage:
  - id: D1
    description: "Consolidated blocking tool_call handler with all-members-evaluated semantics"
    requirement: GATE-01
    verification:
      - kind: integration
        ref: "tests/tool-call-guards.test.mjs"
        status: pass
    human_judgment: false
  - id: D2
    description: "Guard omission/gap policy and documented GATE-GAPS"
    requirement: GATE-02
    verification:
      - kind: unit
        ref: "tests/guard-gaps.test.mjs"
        status: pass
    human_judgment: false
duration: 10min
completed: 2026-12-25
status: complete
---

# Phase 3 Plan 01 Summary: Consolidated Blocking Guard Handler

Implemented the consolidated `tool_call` guard handler covering state-transition, plan-approval, reviewer-scope, and review-freeze with all-member evaluation and documented gap policy.

## Task Commits
1. `a302db5` feat(03-01): add consolidated blocking tool-call guard handler and gap policy

## Deviations from Plan
- Plan-approval/review-freeze/reviewer-scope guards use core pure evaluators plus state/audit fixture checks; state-transition invokes the core hook subprocess. Native-pi manual verification remains documented in GATE-GAPS.md.
