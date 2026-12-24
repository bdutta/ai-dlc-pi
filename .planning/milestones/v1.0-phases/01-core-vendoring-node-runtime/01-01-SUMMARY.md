---
phase: 01-core-vendoring-node-runtime
plan: 01
subsystem: runtime-compat
tags: [vendoring, bun-api, mit-0, manifest]
requires: []
provides:
  - Pinned upstream core/ 2.12.0 snapshot at commit 3ddf616
  - MIT-0 license and attribution notices
  - Deterministic Bun API catalogue script and core-compat-manifest.json
affects: [phase-2, phase-6]
actuals:
  tokens: 12000
  tasks: 3
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Pinned upstream snapshot + machine-readable compatibility patch manifest"
key-files:
  created:
    - UPSTREAM.md
    - THIRD_PARTY_NOTICES.md
    - LICENSE.upstream
    - scripts/catalogue-bun-api.mjs
    - core-compat-manifest.json
    - tests/vendor.test.mjs
    - tests/compat-static.test.mjs
  modified:
    - package.json
    - .gitignore
key-decisions:
  - "Vendor core/ unmodified from commit 3ddf616 and catalogue all 217 Bun/shebang/entry-guard sites before patching"
  - "Keep compatibility patch manifest machine-readable and drift-checked"
patterns-established:
  - "Catalogue --write/--check pattern guards vendored snapshot compatibility drift"
requirements-completed: [CORE-01]
coverage:
  - id: D1
    description: "Vendored core/ 2.12.0 snapshot with MIT-0 attribution and pinned commit"
    requirement: CORE-01
    verification:
      - kind: unit
        ref: "tests/vendor.test.mjs"
        status: pass
    human_judgment: false
  - id: D2
    description: "Complete Bun API call-site catalogue and patch manifest"
    requirement: CORE-01
    verification:
      - kind: unit
        ref: "tests/compat-static.test.mjs"
        status: pass
    human_judgment: false
duration: 12min
completed: 2026-12-24
status: complete
---

# Phase 1 Plan 01 Summary: Core Vendoring & Bun API Catalogue

Vendored upstream `awslabs/aidlc-workflows` `core/` at 2.12.0 commit `3ddf616` with MIT-0 attribution and a deterministic Bun API catalogue.

## Accomplishments
- Copied 342-file `core/` snapshot verbatim with `LICENSE.upstream`, `THIRD_PARTY_NOTICES.md`, `UPSTREAM.md`.
- Added `scripts/catalogue-bun-api.mjs` (`--write`/`--check`) and `core-compat-manifest.json` cataloguing 217 sites across 19 distinct symbols.
- Added vendor and manifest drift tests.

## Task Commits
1. `7367e42` feat(01-01): vendor upstream core 2.12.0 snapshot
2. `43ed872` feat(01-01): add Bun API catalogue and manifest
3. `ea68f3d` test(01-01): add vendor and manifest completeness tests

## Deviations from Plan
None - plan executed as written.

## Next Phase Readiness
Snapshot and manifest ready for the Bun→Node shim patch pass.
