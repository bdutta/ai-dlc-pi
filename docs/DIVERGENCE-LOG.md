# Divergence Log

Harness-forced adaptations from upstream AI-DLC 2.12.x, each with rationale and verification.

| ID | Requirement(s) | Adaptation | Rationale | Verification |
|----|----------------|------------|-----------|--------------|
| D-01 | CORE-02, CORE-03 | Bun→Node compatibility shim (`compat/bun-shim.ts`, markdown renderer, portable locks/TOML/JSONC/FFI stubs) | Node ≥22.13 is the pi/pig runtime; Bun is dev/CI reference only | `tests/compat/shim.test.mjs`, `tests/differential/golden.test.mjs`, `tests/node-runtime.test.mjs` |
| D-02 | CORE-01, ENGN-03 | Compiled stage-graph/scope-grid data included and Node source-memory fallback | Vendored source layout lacks dist packaging; engine runs offline on Node | `tests/stage-graph.test.mjs`, `node core/tools/aidlc-graph.ts compile --check` |
| D-03 | HARN-01, ENGN-02 | pi/pig registered in core model-harness metadata + harness manifests | Harness names must resolve in model policy/doctor/config seams | `tests/harness-manifests.test.mjs` |
| D-04 | HARN-01 | Native-pi manual validation (local pi symlink to pig) | Development machine has no distinct pi binary | `docs/GATE-GAPS.md`, `03-VALIDATION.md`, `05-VALIDATION.md`; PiG isolated load tests |
| D-05 | BOOT-01, HARN-02 | Standalone `bin/aidlc` + in-session `/aidlc init` fallback | Harness contributed top-level CLI paths not assumed; never fake command | `tests/bootstrap.test.mjs`, `tests/cli.test.mjs`, `docs/PACKAGING-TRUST.md` |
| D-06 | EXEC-02 | Child sessions (`newSession`/`fork`) replace Task/subagent with parent-written dispatch/completion receipts and depth budget <8 | pi/pig lack native Task tool; PiG child depth max 8 | `tests/dispatcher.test.mjs`, `tests/delegated-rules.test.mjs` |
| D-07 | EXEC-03 | Reviewer isolation by construction (tool allowlist + scoped cwd/worktree) | Child sessions have no per-call agent identity isolation | `tests/reviewer-isolation.test.mjs` |
| D-08 | GATE-01, GATE-02 | Consolidated tool_call guard handler; guard gaps omitted/documented rather than advisory-only | Harness seam must hard-block; local native-pi verification manual | `tests/tool-call-guards.test.mjs`, `tests/guard-gaps.test.mjs`, `docs/GATE-GAPS.md` |
| D-09 | ADVN-02 | Plugins project into `.pi/.pig/plugins/<name>` additive descriptors | PiG has no native plugin runtime concept | `tests/plugin-projection.test.mjs`, `docs/PLUGINS.md` |
| D-10 | HARN-02 | Project trust/packaging behavior documented; explicit members validated | PiG project resources require trust; local pi symlink | `tests/package-validation.test.mjs`, `docs/PACKAGING-TRUST.md` |
| D-11 | CORE-04, QUAL-01, QUAL-02 | Core edits restricted to enumerated manifest patches (Bun seams, harness names, .ts imports, Node layout) | Preserves read-only methodology snapshot and re-vendor path | `core-compat-manifest.json`, `tests/compat-static.test.mjs`, `tests/revendor.test.mjs` |
