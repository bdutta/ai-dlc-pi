---
phase: 06
slug: advanced-parity-fidelity-audit
researched: 2026-12-25
confidence: high
---

# Phase 6 Research: Advanced Parity & Fidelity Audit

## Objective

Complete remaining upstream capabilities (adaptive composer, five auxiliary skills, strict-additive plugin
mechanism, team/multi-repo claims/releases/worktrees/pipeline chains) and prove fidelity with an end-to-end
test suite, a complete divergence log, and an exercised upstream re-vendor procedure.

## Current Baseline (Phases 1–5)

| Fact | Evidence |
|------|----------|
| Core vendored 2.12.0 snapshot with Node shim, compiled graph/scope data, and 157/157 tests passing | `core/`, `core-compat-manifest.json`, Phase 1–5 verification reports |
| Engine/conductor/state/artifacts/guards/human authority/execution modes/Construction/swarm adapters exist | `extensions/adapters/*` |
| `/aidlc` command surface supports `compose` flag parsing/routing to engine `next compose`; question limits and approval chain exist | `extensions/commands/aidlc-command.ts`, `extensions/adapters/questions.ts`, `approval.ts` |
| Packaging validates via PiG with explicit members; trust behavior documented; standalone bootstrap CLI | `package.json`, `extensions/adapters/packaging.ts`, `docs/PACKAGING-TRUST.md`, `bin/aidlc` |
| Skeleton/initial divergence records exist (`docs/GATE-GAPS.md`, `UPSTREAM.md`, `core-compat-manifest.json`) but no unified divergence log or re-vendor procedure yet | `docs/GATE-GAPS.md`, `UPSTREAM.md` |
| Core composer primitives exist: `aidlc-graph.ts` `composerScoresPath`, `openComposerScores`, `composerProposalErrors`, `resolvePlanForScope`, `creationSettingsFor`, `customPlanStart`, `approvedComposerPlan`, `composerProposals`/`saveComposedScope`; composer knowledge at `core/knowledge/aidlc-composer-agent/composing.md`; scopes in `core/scopes/`; stage graph 33 stages/11 scopes | source inspection |
| Core auxiliary skills exist under `core/skills/aidlc-{issue-report,knowledge,outcomes-pack,replay,session-cost}/SKILL.md`; package currently lists `pi.skills: []` | directory listing, `package.json` |
| Core plugin tooling exists: `aidlc-plugin.ts` (`discoverPluginInventory`, `comparePluginState`, `pluginSourceHash`), `aidlc-plugin-validate.ts` (validation findings/contribution paths/commands), `aidlc-plugin-create.ts` (`scaffoldFiles`, `createPluginScaffold`), `aidlc-plugin-emit.ts` (`pluginBuildLockPath`, `readPluginTargets`, `writeFirstPartyCatalogues`), `aidlc-plugin-build.ts`, `aidlc-plugin-test.ts` | source inspection |
| Core team/multi-repo tooling exists: `aidlc-unit-teams.ts` (`homeLocation`, `claimsOnBranches`, `unitDependencies`, `workspaceHomeLocation`, `soleRemote`), `aidlc-unit-holders.ts` (claim refs/registry, home copies), `aidlc-unit-landing.ts`, `aidlc-worktree.ts` (worktree main, `stagedLandingClashFiles`, symlink/anchor guards), `aidlc-bolt.ts`, `aidlc-swarm-source.ts` (source snapshots/changes), `aidlc-unit.ts` (claim records/views), `aidlc-log.ts` (`routesWave`, unit directives) | source inspection |
| PiG docs: plugins not a PiG-native package concept; package extensions/skills explicit members; skills discovered from package `pi.skills` members or trusted project/user locations; worktrees/claims normal filesystem/git features | `packages.md`, `skills.md`, `extensions.md`, `trust.md` |

## Key Surfaces to Implement

### Composer (ENGN-10)
- `/aidlc compose <request>`: analyze request deterministically using stage graph/scope metadata/scoring helpers (scope keyword/name matching, request project-type detection, depth/test-strategy heuristics) to propose `{ scope, depth, testStrategy, projectType?, stages? }`, present proposal as a human confirmation ask (using questions adapter + approval/human-turn chain), and only proceed after recorded human confirmation (`validateApproval` message id/words). Save/apply confirmed plan via engine/compose semantics or settings; expose proposal structure/choices; never silently apply unconfirmed plan.
- Adapter functions: `proposePlan({ request, projectDir?, currentScope? })`, `formatComposerAsk(proposal)`, `confirmComposerProposal({ projectDir, proposal, messageId, words?, expectedFingerprint? })` (uses approval chain), `applyConfirmedProposal` (settings/config update); tests for scope classification/proposal choice/confirmation accept/reject/fabricated rejection.

### Auxiliary skills (ADVN-01)
- Core has 5 skills: `issue-report`, `knowledge`, `outcomes-pack`, `replay`, `session-cost`. Package them in `package.json` explicit `pi.skills` member list (paths to `core/skills/aidlc-*/SKILL.md` or packaged copies), expose `extensions/adapters/skills.ts` listing/reading skill metadata (name/description/path) for all 5, validate skill frontmatter/descriptions, and provide availability check for Pi/PiG discovery/package validation.
- Tests assert 5 skills listed with valid frontmatter/descriptions, package manifest explicit skill members point to existing files, and PiG package validation still passes.

### Plugin mechanism (ADVN-02)
- Core plugin model is strict-additive plugin folders (stages/agents/scopes/sensors/contributions) validated/built/emitted by core plugin tools. Pi/PiG adaptation: project plugin inventory scanning from workspace/plugin directories, validation of plugin manifests using core `aidlc-plugin-validate`, scaffold creation via `aidlc-plugin-create`, projection descriptors for pi/pig (including contributions and target paths); no PiG-specific plugin runtime required if plugins compose into core assets used by extension.
- Adapter functions: `discoverPlugins`, `validatePlugin(path)`, `createPluginTemplate(name)`, `projectPluginForHarness(plugin, harness)`; tests scaffold/validate a temp plugin, reject malformed/duplicate plugin contributions, project additive stages/agents/scopes/sensors/contributions for pi/pig.

### Team / multi-repo (ADVN-03)
- Claims/releases: use core claim record refs/branches (`claimBranchRef`, `claimRecordRef`, `homeCopy...`), claim/release operations in test git repo/worktree; home claims (`homeLocation`), multi-repo pipeline chains (`unitLikelyRepos`/`unitDependencies`/pipeline record), worktrees (`aidlc-worktree.ts` layout/guards). Adapter wraps core functions and provides deterministic filesystem/git helpers; tests create temp git repo(s), simulate claim/release record, home claim, multi-repo pipeline chain and worktree creation/isolation/clash guard.
- No live remote network required; use local bare/file repos/temp dirs.

### Fidelity suite, divergence log, re-vendor (QUAL-01, QUAL-02, CORE-04)
- `tests/fidelity-e2e.test.mjs`: end-to-end flow covering engine differential parity (fixtures/golden), guard blocking/refusal, fresh-session resume, compaction duplicate-row behavior, delegated child execution/reviewer isolation, construction/swarm, CLI/config/doctor. Can orchestrate existing test modules/adapter flows under Node temp fixture; keep runtime bounded (<30s).
- `docs/DIVERGENCE-LOG.md`: record every harness-forced adaptation with requirement/rationale/verification: (1) Bun→Node shim + markdown renderer/locks/TOML etc., (2) compiled graph data + source hot path, (3) local pi binary symlink + native-pi manual validation, (4) harness registration pi/pig and manifest limits, (5) CLI contribution fallback (standalone bin/aidlc + in-session init), (6) child sessions replacing Task/subagent with parent-recorded receipts and depth budget <8, (7) guard gaps (native-pi manual; state-based guard simplification if any), (8) plugin projection rather than native PiG plugin runtime, (9) trust/packaging behavior.
- `docs/REVENDOR.md` + `scripts/revendor.mjs`: documented steps to fetch/checkout upstream pinned tag/commit into snapshot, verify commit/version/license, replace `core/` via safe copy, re-apply enumerated patches from `core-compat-manifest.json` / patch script, regenerate compiled graph data, run `catalogue-bun-api --write`, re-run Bun golden generation + Node differential suite, update manifest/UPSTREAM; script supports `--check`/dry-run and can exercise a synthetic upstream patch in temp copy in tests (no network required).
- Tests: `tests/revendor.test.mjs` verifies script dry-run/check rejects missing/wrong commit/version or unrecorded core diff, and applies a controlled temp patch to a copy successfully; divergence log test asserts each documented divergence has rationale+verification and covers all known adaptations.

## Recommended Plan Decomposition (4 plans per roadmap)
1. **06-01 — Composer and auxiliary skills**: `extensions/adapters/composer.ts`, `extensions/adapters/skills.ts`, `package.json` skills members, `tests/composer.test.mjs`, `tests/auxiliary-skills.test.mjs` (ENGN-10, ADVN-01).
2. **06-02 — Plugin mechanism projection**: `extensions/adapters/plugins.ts`, `docs/PLUGINS.md`, `tests/plugin-projection.test.mjs` (ADVN-02).
3. **06-03 — Team/multi-repo support**: `extensions/adapters/team.ts`, `extensions/adapters/worktrees.ts`, `tests/team-claims.test.mjs`, `tests/multi-repo-worktrees.test.mjs` (ADVN-03).
4. **06-04 — Fidelity test suite, divergence log, upstream re-vendor procedure**: `docs/DIVERGENCE-LOG.md`, `docs/REVENDOR.md`, `scripts/revendor.mjs`, `tests/fidelity-e2e.test.mjs`, `tests/revendor.test.mjs` (QUAL-01, QUAL-02, CORE-04).

## Validation Architecture

| Layer | Command | Proves |
|-------|---------|--------|
| Full suite | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` | All Phase 1–6 tests green under Node without Bun |
| Composer/skills | `node --test tests/composer.test.mjs tests/auxiliary-skills.test.mjs` | proposal/confirmation/authority + 5 skills packaged/valid |
| Plugins | `node --test tests/plugin-projection.test.mjs` | strict-additive plugin scaffold/validation/projection pi/pig |
| Team/multi-repo | `node --test tests/team-claims.test.mjs tests/multi-repo-worktrees.test.mjs` | claims/releases/home claims/pipeline chains/worktrees |
| Fidelity/revendor | `node --test tests/fidelity-e2e.test.mjs tests/revendor.test.mjs` + `node scripts/revendor.mjs --check` | E2E parity/guards/resume/delegation; divergence log completeness; re-vendor dry-run/patch exercise |
| Packaging | `pig package validate . --json` / `pig install --validate-only --json .` | Explicit members incl. skills remain valid |

Every ENGN-10/ADVN-01..03/QUAL-01..02/CORE-04 requirement maps to automated tests; fixtures under `os.tmpdir()` cleaned up.

## Risks / Pitfalls
- Composer must not apply proposals without recorded human confirmation; reuse approval chain; test fabricated/missing approval rejected.
- Skills package membership must be explicit and paths must exist; PiG package validation must still pass.
- Plugin projection must be strictly additive and reject invalid/duplicate contributions; do not invent PiG plugin runtime.
- Team/multi-repo tests must avoid network; use local temp git repos/worktrees and guard symlink/clash paths.
- Re-vendor must be safe/dry-run capable and never silently overwrite hand edits; divergence log must capture every harness-forced adaptation with verification.
- Local pi symlink caveat and missing SECURITY.md audits remain documented divergence/warning items.

## Sources
- Phase 1–5 deliverables/verification reports; core tools listed above; PiG docs bundle; `.planning/research/{ARCHITECTURE,FEATURES,PITFALLS,STACK}.md`.
