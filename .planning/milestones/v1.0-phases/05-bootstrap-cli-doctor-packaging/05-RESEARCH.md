---
phase: 05
slug: bootstrap-cli-doctor-packaging
researched: 2026-12-25
confidence: high
---

# Phase 5 Research: Bootstrap, CLI, Doctor & Packaging

## Objective

Make the extension installable and usable on `pi` and `pig`: bootstrap a project runtime tree from CLI
or in-session fallback, provide the `/aidlc` command surface with all flags, diagnose install/runtime/
trust/config/state health, expose config/onboarding/model-policy diagnostics, validate packaging/trust,
and render questions/status surfaces within measured harness limits.

## Current Baseline (Phases 1–4)

| Fact | Evidence |
|------|----------|
| Extension factory and explicit package manifest members exist; `pig package validate . --json` and `pig install --validate-only --json ./` pass (`registered:true`, runtime subprocess) | `package.json`, `extensions/index.ts`, `tests/pi-load.test.mjs` |
| Workspace layout/cursors and artifact validation exist | `extensions/adapters/workspace.ts`, `artifacts.ts`, `tests/workspace-layout.test.mjs` |
| Conductor, state, session, rules, sensors, guard, approval, dispatcher, construction, swarm adapters exist | Phases 2–4 verification reports; 135/135 tests pass |
| Core bootstrap/doctor/config tooling exists: `core/tools/aidlc-init.ts` (`main`, config/init verbs, TOML parsing, managed blocks), `aidlc-doctor.ts` (`main`, `modelsPolicyCheck`, update checks), `aidlc-workspace-doctor.ts` (`workspaceManifestChecks`), `aidlc-config-diagnostics.ts` (`trustStatus`, `probeRuntime`, provider/menu/issue helpers, `HARNESS_PRODUCT_NAMES` incl. pi/pig), `aidlc-settings.ts` (`readSettingsTarget`, project/local settings paths) | source inspection |
| Harness manifests declare `harnessDir`, `invoke: "/aidlc"`, `transport`, `questionOptions: 5`, `directiveMaxBytes: 28000` | `harness/pi/manifest.ts`, `harness/pig/manifest.ts` |
| Local `pi` executable is a symlink to `pig` (`readlink -f` -> `/home/bdutta/.local/bin/pig`) | environment probe |
| PiG docs: project-local extensions/skills load only in trusted projects; untrusted print mode needs `--approve` or saved trust; trust decisions stored in `~/.pig/agent/trust.json` keyed by canonical path; package explicit `pi` block loads only declared members; `pig package validate` / `pig install --validate-only --json` validate without installing | `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/extensions.md`, `trust.md`, `packages.md`, `skills.md` |
| PiG docs: extension commands/tools/UI bridge; `ctx.ui.setStatus(key, text)`/widgets available where supported; question pickers limit options (manifest questionOptions 5; Copilot/Codex smaller upstream), directive cap manifest 28000 | `extension-api.md`, `harness/*/manifest.ts` |

## Key Surfaces to Implement

### Bootstrap (BOOT-01)
- Standalone Node CLI `bin/aidlc` (`#!/usr/bin/env node`) implementing `init`, `version`, and forwarding `doctor`/`config` to adapter helpers (avoids relying on unsupported contributed `pi aidlc`/`pig aidlc` top-level command paths; if harness CLI contribution is proven unavailable, standalone CLI + `/aidlc init` is the documented fallback per roadmap/STACK).
- `extensions/adapters/bootstrap.ts`: `initProject({ projectDir, harness, force?, dryRun? })` writing harness-native runtime tree:
  - `aidlc/active-space` default, `aidlc/spaces/<space>/intents/`, `.aidlc-engine/` layout (reuse Phase 2 workspace adapter)
  - `aidlc.settings.json` / local settings defaults/config file
  - `aidlc-state.md` template seed? Bootstrap layout/state scaffold per upstream `aidlc-init` layout, without overwriting existing user state/artifacts; preserve/merge managed blocks.
  - Managed `.gitignore` and `.gitattributes` blocks with markers (`# AI-DLC ... BEGIN/END` or upstream marker identity from core templates) preserving user content outside block. Reuse `core/templates/dot-gitattributes` for managed lines.
  - Harness directory mark/resource bootstrap for `.pi`/`.pig` layout (e.g. extension resource/config note or harness metadata), config file and state layout.
- In-session fallback `/aidlc init` command calls same bootstrap helper in-process; test idempotence/no overwrite of existing state and managed-block preservation.

### `/aidlc` command surface & question rendering (BOOT-02, HARN-03)
- `extensions/commands/aidlc-command.ts`: parse `/aidlc <request>` and flags: `--status`, `--stage <slug>`, `--phase <phase>`, `--scope <scope>`, `--depth <minimal|standard|comprehensive>`, `--test-strategy`, `--project-type <greenfield|brownfield>`, `--resume`, `--help`, `--version`, `compose`; preserve request text; return structured result/route to conductor/engine; unknown flags yield helpful usage error; `--help`/`--version` local; `--status` reads disk state/definitions via state adapter; stage/phase/scope/depth/test-strategy/project-type/resume/compose route to engine `next` with proper flags/args.
- Wire command handler in `extensions/index.ts` replacing/expanding smoke command while preserving `--version` smoke.
- `extensions/adapters/questions.ts`: `QUESTION_LIMITS` per harness manifest (`questionOptions` max options 5 or measured host limit, max label/message lengths), `normalizeQuestion(question, limits)` enforcing option count/order, truncating/preserving required Other/single-choice semantics, re-lettering choices A.. when needed; `renderQuestion(question, limits)` returns host-structured ask or numbered fallback; reject/normalize oversized payloads. Measure/record limits in docs/validation tests (fake host option count enforcement; manifest values).

### Doctor, config, onboarding, model policy (BOOT-03, BOOT-04)
- `extensions/adapters/doctor.ts`: `runDoctor({ projectDir, harness, env? })` returning checks/report `{ ok, checks:[{id,status,summary,fix?}], install, runtimeTree, trust, config, stateVersion, modelPolicy }` for pi/pig: install/package presence, runtime tree (`aidlc/` workspace, harness dir/config), trust/config diagnostics (reuse core settings/config-diagnostics/trustStatus helpers where feasible; temp project tree), state version check reading `aidlc-state.md` State Version (current 8) and missing/corrupt indication, model policy diagnostics. `/aidlc --doctor` outputs readable summary and structured health; exit/non-zero semantics in CLI.
- `extensions/adapters/config.ts` + onboarding: `getConfig`/`setConfig`/`listConfig` over settings files (project/local/machine via core settings paths), model policy/provider/trust diagnostics exposure, `onboardingGuidance({ projectDir, harness })` returning next steps (init/trust/config/doctor) and command examples; no secrets in diagnostics.
- Tests: doctor temp tree fresh/healthy/invalid-state/missing-config/untrusted cases for both pi/pig (in-process; trust file simulation), config get/set/list round-trip, model policy diagnostics, onboarding guidance.

### Packaging, trust, status (HARN-02, HARN-04)
- `extensions/adapters/packaging.ts`: `validatePackage()` wrapping `pig package validate` / `pig install --validate-only --json` (or in-process manifest validation fallback for pi when no distinct binary), explicit member/tool/command inventory listing, `trustGuidance()` documenting project vs global trust (`~/.pig/agent/trust.json`, `--approve`, untrusted project loads nothing) and validating `package.json` `pi` member list explicitly.
- `extensions/adapters/status.ts`: compute progress/status summary from disk state (`deriveStateFromDisk`: active stage/phase, completed/total stages, active unit/status) and push to host UI surfaces when available via `ctx.ui.setStatus("aidlc", text)` / optional widget/statusline; safe no-op when UI unavailable; update on `session_start`/stage changes/compaction/`agent_settled`.
- Docs `docs/PACKAGING-TRUST.md` documenting install (`pi`/`pig` package flow), explicit member listings, validation commands, project-vs-global trust behavior and local-pi symlink caveat.
- Tests: `tests/package-validation.test.mjs` validates package JSON explicit members, runs pig validate/install validate-only where binary present (and asserts documented pi fallback), checks no undeclared members; `tests/status-surface.test.mjs` tests status text for stage/unit progress and fake host ctx.ui.setStatus calls, no throw when UI absent.

## Recommended Plan Decomposition (4 plans per roadmap)

1. **05-01 — Bootstrap CLI and in-session fallback**
   - `bin/aidlc`, `extensions/adapters/bootstrap.ts`, `/aidlc init` wiring, `tests/bootstrap.test.mjs`, `tests/cli.test.mjs`.
   - Requirements: BOOT-01.
2. **05-02 — `/aidlc` command surface, flags, and question rendering limits**
   - `extensions/commands/aidlc-command.ts`, `extensions/adapters/questions.ts`, `extensions/index.ts`, `tests/aidlc-command.test.mjs`, `tests/question-rendering.test.mjs`.
   - Requirements: BOOT-02, HARN-03.
3. **05-03 — Doctor, config lifecycle, onboarding, model policy diagnostics**
   - `extensions/adapters/doctor.ts`, `extensions/adapters/config.ts`, `extensions/commands/onboarding.ts`, `/aidlc --doctor` wiring, `tests/doctor.test.mjs`, `tests/config-onboarding.test.mjs`.
   - Requirements: BOOT-03, BOOT-04.
4. **05-04 — Packaging, trust validation, and progress/status surfaces**
   - `extensions/adapters/packaging.ts`, `extensions/adapters/status.ts`, `docs/PACKAGING-TRUST.md`, `package.json` (if needed), `tests/package-validation.test.mjs`, `tests/status-surface.test.mjs`.
   - Requirements: HARN-02, HARN-04.

## Validation Architecture

| Layer | Command | Proves |
|-------|---------|--------|
| Full Node suite | `node --test tests/*.test.mjs tests/compat/*.test.mjs tests/differential/*.test.mjs` | All prior + Phase 5 tests pass without Bun |
| Bootstrap/CLI | `node --test tests/bootstrap.test.mjs tests/cli.test.mjs` | init layout/managed blocks/idempotence, CLI init/version fallback, in-session init |
| Command/questions | `node --test tests/aidlc-command.test.mjs tests/question-rendering.test.mjs` | All `/aidlc` flags, request forwarding, question limits enforcement |
| Doctor/config | `node --test tests/doctor.test.mjs tests/config-onboarding.test.mjs` | Doctor checks both harnesses, config round-trip, onboarding/model policy diagnostics |
| Packaging/status | `node --test tests/package-validation.test.mjs tests/status-surface.test.mjs` + `pig package validate . --json` / `pig install --validate-only --json .` | Explicit members, trust docs/validation, status/unit progress surfaces |

Every BOOT-01..BOOT-04 and HARN-02..HARN-04 requirement maps to automated tests; temporary project
fixtures under `os.tmpdir()` cleaned up; local pi symlink caveat documented for manual/native validation.

## Risks / Pitfalls

- **CLI contribution may be unavailable**: do not fake `pi aidlc`/`pig aidlc`; ship standalone `bin/aidlc` and in-session `/aidlc init` fallback and document divergence.
- **Managed blocks**: never corrupt user `.gitignore`/`.gitattributes`; markers/merge/idempotence required.
- **Trust**: project-local extension/skills do not load untrusted; document `--approve`/saved trust and validate global vs project behavior.
- **Question limits**: enforce measured manifest limits (option counts, message sizes, directive cap) without dropping required choices.
- **Doctor false positives**: missing/untrusted project should return actionable checks/fixes, never crash; state version 8 recognized.
- **Local pi symlink to pig**: run PiG validations live; document native-pi package/CLI validation as manual.

## Sources

- Phase 1–4 deliverables and verification reports.
- Core tools: `aidlc-init.ts`, `aidlc-doctor.ts`, `aidlc-workspace-doctor.ts`, `aidlc-config-diagnostics.ts`, `aidlc-settings.ts`, `aidlc-message-store.ts`, `aidlc-rules-held.ts`, `aidlc-templates/dot-gitattributes`.
- PiG docs bundle `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/` (`extensions.md`, `trust.md`, `packages.md`, `skills.md`, `extension-api.md`, `commands.md`).
