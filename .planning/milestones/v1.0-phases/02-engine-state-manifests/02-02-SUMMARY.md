---
phase: 02-engine-state-manifests
plan: 02
subsystem: definitions
tags: [stage-graph, scope-grid, agents, knowledge]
requires:
  - phase: 02-engine-state-manifests
    provides: conductor and harness manifests
provides:
  - Typed definitions adapter for stages/scopes/agents/knowledge layers
  - Node-passing graph compile/check and full definition validation
affects: [phase-3, phase-4, phase-6]
actuals:
  tokens: 6000
  tasks: 3
  commits: 1
tech-stack:
  added: []
  patterns:
    - "Derive all definition lists from compiled JSON + source files; no hardcoded stage/scope lists"
key-files:
  created:
    - extensions/adapters/definitions.ts
    - tests/stage-graph.test.mjs
    - tests/definitions.test.mjs
  modified:
    - core/tools/aidlc-graph.ts
    - core-compat-manifest.json
key-decisions:
  - "Add source-tree memory fallback in aidlc-graph rulesDir so Node compile/check works on vendored core layout"
requirements-completed: [ENGN-03]
coverage:
  - id: D1
    description: "All 5 phases/33 stages/11 scopes/14 agents/14 knowledge layers resolve and compile check passes"
    requirement: ENGN-03
    verification:
      - kind: unit
        ref: "tests/stage-graph.test.mjs"
        status: pass
      - kind: unit
        ref: "tests/definitions.test.mjs"
        status: pass
    human_judgment: false
duration: 10min
completed: 2026-12-24
status: complete
---

# Phase 2 Plan 02 Summary: Stage Graph, Scope Grid & Definitions

Added the definitions adapter and validated all 33 stages, 11 scopes, 14 agents, and 14 knowledge layers under Node.

## Task Commits
1. `c81e5bb` feat(02-02): add definitions adapter and verify full graph/scope/agent resolution

## Deviations from Plan
- Fixed `aidlc-graph.ts` source-tree memory resolution (core/memory fallback) so `node core/tools/aidlc-graph.ts compile --check` exits 0.
