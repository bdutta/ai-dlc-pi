<!-- GSD:project-start source:PROJECT.md -->

## Project

**AI-DLC for Pi and PiG**

A TypeScript/Node extension that brings the full AWS AI-DLC (AI-Driven Development Life Cycle) workflow to the `pi` and `pig` agentic coding harnesses. It reproduces the latest `awslabs/aidlc-workflows` methodology faithfully — the same prescriptive phases, stages, artifacts, approval gates, rules, and resumable on-disk state — adapted only where the harness cannot express the original behaviour.

**Core Value:** Running `/aidlc <request>` in `pi` or `pig` drives the complete AI-DLC lifecycle (5 phases, 33 stages, 14 agents, 11 workflow profiles) with faithful artifacts written to disk, deterministic approval gates enforced, and the ability to resume across sessions.

### Constraints

- **Tech stack**: TypeScript/Node extension (Node ≥ 22.13 on pig) reusing upstream `core/`; single codebase targeting both `pi` and `pig`.
- **Fidelity**: Prescriptive AI-DLC stage names, artifacts, gates, and approval rules must match upstream; divergences allowed only for harness limitations and must be documented.
- **Source of truth**: Upstream source code is supreme; docs only for clarification.
- **License**: Upstream is MIT — reuse permitted; attribution/license handling required.
- **Targets**: `pi` and `pig` only.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

## Executive summary

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| TypeScript | `^6.0.3` (upstream's pin) | Extension, adapters, CLI, and vendored core | Matches upstream exactly (`tsconfig.json`: `ESNext`, `moduleResolution: bundler`, `allowImportingTsExtensions`). Both harnesses load TS source directly (pi in-process, pig via its Node compatibility runtime) — no transpiler needed at runtime. Using the same major as upstream avoids a second TS dialect to reconcile. |
| Node.js | `>= 22.13` (floor); local dev `v24.15.0` | Runtime for pig extensions (isolated Node process) and for the CLI | Pig's documented floor is Node ≥ 22.13 (type-stripping is enabled there, so `.ts` files with explicit extensions run natively). Pi also runs Node. Node 22.13+ is the *intersection* — pin it as `engines.node`, not a newer version that pig may not yet support. |
| Pi canonical Extension API | (host-provided) | `default export` factory, `pi.on(...)`, `pi.registerCommand`, `pi.registerTool`, `ctx.*` | This is the shared surface: pi loads it in-process; pig bridges the identical API over a length-prefixed JSON socket to an isolated Node process (`extension-api.md`). One factory, two hosts — no dual implementations. |
| Upstream AI-DLC core | 2.12.0 (`AIDLC_VERSION`, commit `3ddf616`) | Engine (`aidlc-orchestrate.ts`), stage graph, 14 agents, 11 scopes, rules, sensors, hooks, conductor skill | MIT-licensed; "one core, many harnesses" design. Reuse maximizes fidelity (the project's core value) and avoids a clean-room rewrite of a 33-stage state machine. Vendor a pinned snapshot; do not depend on a live upstream checkout. |
| Bun | `1.3.13` (dev/build only) | Dev tooling: running upstream `scripts/package.ts`, typecheck/lint scripts | Upstream's build tooling is Bun-only (`#!/usr/bin/env bun`). Use Bun *only* in development/CI to regenerate projections; never require it on the end-user machine. |
| `@biomejs/biome` | `2.4.16` | Lint (formatter disabled, as upstream) | Identical to upstream's `biome.json` — vendored core lints identically, no style drift. Do not add a second formatter (no Prettier). |
| `smol-toml` | `1.9.1` | TOML parsing for the Bun→Node shim | Upstream already depends on it (devDependency). Reuse it as a *runtime* dependency for the shim's `Bun.TOML.parse` replacement, instead of adding a new TOML library. |
| Node builtins only | — | Filesystem, child processes, hashing, JSON | Core already uses only `node:fs`, `node:path`, `node:crypto`, `node:child_process`, `node:url`, `node:os`. Zero runtime dependencies beyond `smol-toml` keeps install trivial and avoids supply-chain risk. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node:test` + `node:assert` | built-in | Tests for adapters, guards, CLI, and the Bun→Node shim | Always for extension-owned code. Zero dependencies; Node ≥ 22.13 supports it fully. |
| `typescript` | `^6.0.3` | Typechecking only (`tsc --noEmit`) | Dev/CI only. Runtime uses native type-stripping — do not bundle or transpile for users. |
| `bun-types` | `^1.3.13` | Types for the vendored core | Only in the vendored-core tsconfig; the shim code itself is typed against Node types. |
| `@anthropic-ai/claude-agent-sdk` | `0.3.158` | Upstream devDependency | **Do not use.** It is upstream dev tooling only; the pi/pig extension talks to its host, not to a provider SDK. Listed here to prevent accidental adoption. |

## The Bun→Node portability layer (the critical decision)

| Bun API | Node replacement |
|---------|------------------|
| `Bun.spawnSync` | `child_process.spawnSync` (preserve `exitCode`/stdout/stderr semantics; the engine relays stderr verbatim) |
| `Bun.JSONC.parse` | Strip `//`/`/* */` comments + trailing commas, then `JSON.parse` (upstream JSONC files are simple) — or `jsonc-parser` if a comment-in-string edge case appears |
| `Bun.TOML.parse` | `smol-toml` |
| `Bun.stdin` | `process.stdin` |
| `Bun.sleepSync` / `Bun.sleep` | `Atomics.wait` on a `SharedArrayBuffer` / `setTimeout` |
| `Bun.file` / `Bun.write` | `node:fs` (`readFileSync`, `writeFileSync`) |
| `Bun.Glob` | `node:fs.globSync` (Node ≥ 22.13; pig's packages docs already rely on it) |
| `Bun.semver` | `node:`-free hand-rolled compare, or drop if unused in the ported subset |
| `Bun.which` | `child_process` / `PATH` scan |
| `Bun.CryptoHasher` | `node:crypto` |
| `Bun.markdown` / `Bun.YAML` / `Bun.serve` / `Bun.main` | Only if a ported tool actually uses them; most are in non-ported tooling (docs/release scripts) — audit before patching |

## Harness integration map

| Upstream concept | pi / pig equivalent | Notes |
|------------------|---------------------|-------|
| `PreToolUse` hooks (state-transition, plan-approval, reviewer-scope, review-freeze guards) | `pi.on("tool_call", ...)` returning a blocking verdict | Deterministic enforcement, not prompt convention. The guard logic is reused from `core/hooks/*`; only the *invocation seam* changes (stdin JSON → in-process event). Verify the blocking contract in Phase 1 (MEDIUM confidence — see gaps). |
| Turn-end continuation (`aidlc-continue-workflow`) | `pi.on("turn_end", ...)` | Nudges the conductor to continue the current stage. |
| Session start/end hooks | `pi.on("session_start")` / `pi.on("session_shutdown")` | State sync, audit, compaction acknowledgement. |
| `/aidlc <request>` entry | `pi.registerCommand("aidlc", ...)` | Mirrors upstream Codex entry; pig uses `/aidlc` (not `$aidlc`). |
| Conductor skill | Package `skills/aidlc/SKILL.md` via the `pi` block | Ship the upstream orchestrator skill, token-substituted for pi/pig (harness dir, invocation spelling). |
| Subagent / pipeline / mob stages | Nested child sessions (`ctx.newSession` / `fork`, depth ≤ 8) | No native Task tool exists on either harness. Child sessions are the documented equivalent; isolation + rule delivery must be re-implemented in the adapter and gaps documented. |
| `aidlc --doctor` | `/aidlc --doctor` command + CLI subcommand | Reuse `core/tools/aidlc-doctor.ts`. |
| `pi aidlc init` / `pig aidlc init` | Contributed CLI command + standalone Node CLI (`bin/aidlc`) | See "Bootstrap" below. |

### Bootstrap (`pi aidlc init` / `pig aidlc init`)

- Ship a **standalone Node CLI** (`bin/aidlc`, `#!/usr/bin/env node`, type-stripping-compatible) implementing `init`, `doctor`, `version` — it works even if the harness CLI contribution fails.
- Register the CLI contribution (`aidlc` subcommand under `pi` / `pig`) if the harness supports contributed top-level commands (pig's `commands.md` documents product distributions contributing command paths; pi's equivalent must be verified — MEDIUM confidence).
- In-session fallback: `/aidlc init` slash command runs the same code in-process.
- If CLI contribution proves unavailable on one harness, ship the standalone CLI + `/aidlc init` and record the divergence in the roadmap — do not fake a `pi aidlc` that isn't real.

## Package layout (recommended)

## Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Bun `1.3.13` | Run upstream `scripts/package.ts` to regenerate harness projections during development | Dev/CI only. `bun scripts/package.ts <harness> --check` is the determinism guard upstream uses. |
| TypeScript `^6.0.3` | `tsc --noEmit` over core + adapters + tests | Mirror upstream's three tsconfigs (`tsconfig.json`, `tsconfig.tests.json`, `tsconfig.adapters.json`); keep `NODE_OPTIONS=--max-old-space-size=8192` for core. |
| Biome `2.4.16` | `biome check --error-on-warnings` | Linter only (formatter disabled, matching upstream). No Prettier/ESLint — upstream already carries an unused `eslint` devDep; do not adopt it. |
| `node --test` | Tests | Extension tests run on Node; core differential tests compare against a Bun reference. |
| `pig install --validate-only --json` / `pig package validate` | Validate the package before shipping | Run in CI; also `pi`'s equivalent load check. |

## Installation

# Runtime (no build step): users just install the package

# Development

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| TypeScript/Node, source shipped unbundled | Bundled JS via esbuild/tsup | Only if a host stops loading `.ts` natively. Both hosts currently load TS source — bundling adds a build step for no benefit. |
| Vendored upstream `core/` + Bun→Node patch set | Clean-room reimplementation of the engine | Never for this project — fidelity is the core value; upstream is MIT. Reimplementation only if upstream licensing/behaviour changed. |
| Vendored upstream `core/` + Bun→Node patch set | Require Bun on the user's machine | Only if the patch set proves infeasible for a critical tool — then ship Bun as a bundled sidecar, not a user prerequisite. |
| Node builtins + `smol-toml` | Frameworks (e.g. Zod, commander, yargs) | Avoid: the extension API and Node builtins cover everything needed; every added dependency is install friction on both harnesses. Use only if a concrete need (e.g. JSONC edge cases) appears. |
| Go/Rust/Python pig extension | — | Pi requires TypeScript extensions; a non-TS extension cannot serve both harnesses. TS/Node is the intersection, not a preference. |
| In-process (pi) / isolated Node process (pig) | Go subprocess extension | Rejected for the dual-target requirement; Go is pig-preferred but pi-incompatible. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Bun as a runtime prerequisite | Neither pi nor pig guarantees Bun on the user machine; Node ≥ 22.13 is guaranteed | Node-first + the Bun→Node patch set |
| Clean-room engine rewrite | Loses fidelity to the 33-stage state machine, audit format, and gate semantics; months of re-validation | Vendored upstream `core/` 2.12.0 |
| Prompt-only approval gates | Prose guards demonstrably fail (upstream's own plan-approval field report: conductor generated code before approval) | Blocking `tool_call` handlers reusing `core/hooks/*` logic |
| A second formatter/linter (Prettier, ESLint) | Upstream standardizes on Biome 2.4.16; dual tooling drifts | Biome only |
| `@anthropic-ai/claude-agent-sdk` / provider SDKs in the extension | The host owns providers; the extension must be model-agnostic | Host `ctx.complete()` / session APIs |
| Deno / Python / Go for the shared core | Pi extensions are TS-only; non-TS breaks the single-codebase requirement | TypeScript/Node |
| `npm` workspaces / monorepo tooling | Single package, no sub-packages needed | One `package.json` with `pi` + `pig` blocks |
| Upstream `dist/` projections as the shipped artifact | Projections are per-harness file trees for shell-launched tools; pi/pig load TS extensions, not shell trees | Ship source + the extension factory; project only the skill/agent assets |

## Stack Patterns by Variant

- Audit whether the tool is actually needed for pi/pig; if not, exclude it from the port.
- If needed, add the smallest Node replacement to `compat/bun-shim.ts` and a differential test — never fork the tool's logic.
- Ship the standalone `bin/aidlc` CLI and the in-session `/aidlc init` command; document the divergence. Do not stub a fake subcommand.
- Serialize the delegation, document the adaptation, and keep the stage semantics (artifacts, gates) identical. Fidelity of *artifacts and gates* outranks concurrency.
- Re-vendor the snapshot, re-apply the patch set, re-run differential tests. Pin the version in `package.json` and in the conductor skill; never float `@latest` for the vendored core.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| Node `>= 22.13` | TypeScript `^6.0.3` | Native type-stripping requires `.ts` imports with extensions (`allowImportingTsExtensions`); upstream tsconfig already does this. |
| Node `>= 22.13` | `smol-toml 1.9.1` | Pure JS; no Node version constraint beyond the floor. |
| TypeScript `^6.0.3` | `bun-types ^1.3.13` | Matches upstream's devDependency set exactly. |
| Upstream core 2.12.0 | Bun `1.3.13` (dev only) | `scripts/package.ts` is a Bun script; regeneration needs Bun in dev/CI, not on end-user machines. |
| Pi canonical API | PiG Node compatibility runtime | Pig bridges the identical API; `extensions/sdk-ts` adds PiG-only declarations — use them only for pig-specific calls, keep the shared factory host-neutral. |

## Gaps / verify in Phase 1

- **MEDIUM — `tool_call` blocking contract:** pig docs describe extension `tool_call` handlers as permission gates and the project brief assumes blocking verdicts, but the local docs bundle does not spell out the exact return shape. Verify against a live pig/pi host before wiring the guards; if a guard cannot block, fall back to `turn_end` + `report`-time validation and document the weaker enforcement.
- **MEDIUM — CLI contribution:** pig documents contributed command paths for product distributions; pi's equivalent is not in the local bundle. Verify `pi aidlc init` feasibility early; the standalone CLI + `/aidlc init` fallback covers failure.
- **MEDIUM — Bun→Node patch completeness:** ~190 Bun call sites exist across core+harness+scripts; only the tools actually ported need patching. Phase 1 must enumerate the exact ported subset (engine, state, init, doctor, guards, sensors) and prove directive parity with a Bun reference.
- **MEDIUM — child-session semantics:** depth ≤ 8 is documented, but isolation, rule delivery, and result-return mechanics for delegated agents are not fully specified in the local bundle. Phase 1 must prototype a single delegated stage before committing to swarm/pipeline designs.

## Sources

- Local upstream clone `/tmp/aidlc-workflows` (commit `3ddf616`, `AIDLC_VERSION = "2.12.0"`): `package.json` (TypeScript `^6.0.3`, Biome `2.4.16`, Bun `1.3.13`, `smol-toml 1.9.1`), `tsconfig.json`, `biome.json`, `scripts/package.ts` (Bun-only build), `core/tools/aidlc-orchestrate.ts` (engine + `Bun.spawnSync` composition), `core/hooks/*` (guard contracts), `harness/codex/manifest.ts` (manifest pattern) — **HIGH confidence, code is source of truth**.
- PiG docs bundle `bundle-210a9800c35a6b1c`: `extensions.md` (Node = Pi-compatible default export in isolated Node process), `extension-api.md` (host API, wire protocol), `events.md` (`session_start`/`session_shutdown`/`tool_result`), `packages.md` (`pi` + additive `pig` blocks), `commands.md` (contributed command paths), `skills.md`, `prompt-templates.md` — **HIGH confidence for API shape; MEDIUM for the flagged gaps above**.
- Project brief `.planning/PROJECT.md` — **HIGH confidence for requirements**.

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
