---
phase: 01-core-vendoring-node-runtime
plan: 03
subsystem: extension-scaffold
tags: [pi, pig, extension, smoke, dual-harness]
requires:
  - phase: 01-core-vendoring-node-runtime
    provides: Bun→Node shim and Node runtime
provides:
  - One shared Pi-compatible default-export extension factory
  - Pi/PiG harness manifests and adapter seam
  - Smoke command/tool registered and validated on PiG isolated Node subprocess path
affects: [phase-2, phase-3, phase-4, phase-5]
actuals:
  tokens: 8000
  tasks: 2
  commits: 1
tech-stack:
  added: []
  patterns:
    - "Shared Pi-compatible factory with manifest/adapter host seam"
key-files:
  created:
    - extensions/index.ts
    - extensions/adapters/host.ts
    - extensions/commands/smoke.ts
    - harness/manifest-type.ts
    - harness/pi/manifest.ts
    - harness/pig/manifest.ts
    - tsconfig.json
    - README.md
    - tests/extension.test.mjs
    - tests/pi-load.test.mjs
  modified:
    - package.json
key-decisions:
  - "Detect harness from explicit context/env/config, never executable basename (local pi is symlinked to pig)"
  - "Declare explicit package pi members; validate with pig package validate and pig install --validate-only"
patterns-established:
  - "Extension factory is host-injected and testable with a fake Pi-compatible host"
requirements-completed: [HARN-01]
coverage:
  - id: D1
    description: "Dual-harness extension package scaffold with shared factory, manifests, and smoke command"
    requirement: HARN-01
    verification:
      - kind: unit
        ref: "tests/extension.test.mjs"
        status: pass
      - kind: integration
        ref: "tests/pi-load.test.mjs"
        status: pass
    human_judgment: false
duration: 8min
completed: 2026-12-24
status: complete
---

# Phase 1 Plan 03 Summary: Dual-Harness Extension Package Scaffold

Scaffolded the shared TypeScript/Node extension package with explicit members, harness manifests/adapters, and a working smoke command validated through PiG's isolated Node extension runtime.

## Accomplishments
- Added `extensions/index.ts` default export factory registering `aidlc` command, `aidlc_smoke` tool, and `session_start` handler.
- Added explicit `harness/pi` and `harness/pig` manifests and explicit env/context host detection.
- Added `package.json` `pi.extensions`/`pi.skills` member list and Node `>=22.13` floor.
- `pig package validate . --json` and `pig install --validate-only --json .` both validate and register the factory (`runtime: subprocess`, commands/tools/handlers present).
- In-process Node fake-host factory smoke test passes.

## Task Commits
1. `a396a58` feat(01-03): scaffold dual-harness extension package with smoke command

## Deviations from Plan
- Local `pi` binary is a symlink to `pig`; native-`pi` in-process validation remains the documented manual verification item. The factory itself is exercised in-process under Node with a Pi-compatible fake host.

## Next Phase Readiness
Dual-harness package surface ready for Phase 2 engine/state/manifest wiring.
