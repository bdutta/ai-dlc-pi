---
phase: 03-gate-enforcement-human-authority
plan: 02
subsystem: continuation
tags: [agent_settled, continuation, recursion-cap, carve-outs]
requires:
  - phase: 03-gate-enforcement-human-authority
    provides: blocking tool-call guard seam
provides:
  - agent_settled continuation adapter with aborted/carve-out/cap handling
  - Registered settled-run handler reset on session_start
affects: [phase-4]
actuals:
  tokens: 6000
  tasks: 1
  commits: 1
tech-stack:
  added: []
  patterns:
    - "Continuation only from agent_settled; counts held per session in factory closure and reset on session_start"
key-files:
  created:
    - extensions/adapters/continuation.ts
    - tests/continuation.test.mjs
  modified:
    - extensions/index.ts
key-decisions:
  - "Interactive cap 2, autonomous/Construction cap 8; unknown/diagnostic outputs fail open"
  - "No turn_end/agent_end continuation registration"
requirements-completed: [GATE-03]
coverage:
  - id: D1
    description: "Settled-run continuation with aborts, carve-outs, caps, fail-open behavior"
    requirement: GATE-03
    verification:
      - kind: integration
        ref: "tests/continuation.test.mjs"
        status: pass
    human_judgment: false
duration: 8min
completed: 2026-12-25
status: complete
---

# Phase 3 Plan 02 Summary: Settled-Run Continuation

Implemented `agent_settled`-only continuation with abort suppression, upstream carve-outs, recursion caps, and fail-open diagnostics.

## Task Commits
1. `5b9ee7b` feat(03-02): add settled-run continuation adapter with carve-outs and caps

## Deviations from Plan
None - plan executed as written.
