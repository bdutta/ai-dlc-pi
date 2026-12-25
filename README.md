# AI-DLC for Pi and PiG

An unofficial port of **AWS AI-DLC** ([`awslabs/aidlc-workflows`](https://github.com/awslabs/aidlc-workflows))
as a single TypeScript/Node extension for the [`pi`](https://github.com/pi-in-go/pi) and
[`pig`](https://github.com/pi-in-go/pig) agentic coding harnesses.

This project faithfully reproduces the AI-DLC 2.12.x methodology — 5 phases, 33 stages,
14 agents, 11 workflow profiles/scopes, approval gates, artifacts, rules, sensors, audit trail,
and disk-only resumable state — while adapting it to `pi`/`pig` host seams. The vendored upstream
`core/` snapshot (version `2.12.0`, commit `3ddf616`, MIT-0) lives in `core/` with a minimal
Bun→Node compatibility shim in `compat/`.

> This project was itself developed agentically using the
> [OpenGSD / gsd-core](https://github.com/opengsd/gsd-core) extension with `pig`.

## Features

- **Deterministic engine and conductor** — the upstream engine owns routing and emits typed
  directives; the extension forwards them verbatim and reports outcomes back.
- **Full AI-DLC definitions** — 5 phases / 33 stages / 11 scopes / 14 agents / 14 knowledge layers,
  compiled stage graph and scope grid, artifacts, required-section validation, and 6 sensors.
- **Blocking approval gates** — pre-tool guards (state-transition, plan-approval, reviewer-scope,
  review-freeze), settled-run continuation (`agent_settled`), human-turn/message-record approval
  authority, stage rule delivery, and upstream gate patterns.
- **Execution modes and Construction** — inline stages, subagent/pipeline/mob child-session
  dispatch with briefs, rules and receipts; reviewer isolation; Construction Units, checkpoints,
  per-Unit Plan Approval, walking-skeleton stance, and swarm batches.
- **Disk-only state and resume** — audit-first persistence with locks, fresh-session resume, and
  compaction/session-replacement re-derivation without duplicate audit rows.
- **Bootstrap, CLI, doctor and packaging** — standalone `bin/aidlc` CLI + in-session `/aidlc init`,
  `/aidlc` flags, doctor/config/onboarding, packaging/trust validation, and progress/status surfaces.
- **Advanced parity** — composer, auxiliary skills (issue-report, knowledge, outcomes-pack, replay,
  session-cost), strict-additive plugin projection, and team/multi-repo claims, releases, worktrees
  and pipeline chains.

## Requirements

- **Node.js ≥ 22.13** (native TypeScript type stripping)
- `pi` and/or `pig`
- `git` (for worktrees/team features and normal project use)
- Optional dev/CI only: Bun (for regenerating golden fixtures) and `pig`/`pi` CLI tools

## Install

From the package directory (this repository):

```bash
# PiG
pig install /path/to/ai-dlc-pi

# Pi
pi install /path/to/ai-dlc-pi
```

PiG project-local packages/extensions require project trust: use `/trust` in PiG or pass
`--approve` in non-interactive modes. See [`docs/PACKAGING-TRUST.md`](docs/PACKAGING-TRUST.md) for
packaging, validation and trust details.

You can also validate before installing:

```bash
pig package validate . --json
pig install --validate-only --json .
```

## Initialize a project

Initialize a project with the standalone Node CLI (works for both harnesses):

```bash
node bin/aidlc init --project-dir . --harness pig   # or --harness pi
```

or from inside a session:

```text
/aidlc init
```

`init` creates the `aidlc/` workspace tree (active space/intent layout, `.aidlc-engine/`),
`aidlc.settings.json`, harness metadata (`.pi/` or `.pig/`), and managed
`.gitignore`/`.gitattributes` blocks without overwriting existing state or user lines.

> Harness-contributed top-level `pi aidlc` / `pig aidlc` CLI paths are not assumed; `bin/aidlc`
> and in-session `/aidlc init` are the supported bootstrap fallback.

## Configure and diagnose

```bash
# Diagnose install, runtime tree, config, trust, state version and model policy
/aidlc --doctor
node bin/aidlc doctor --project-dir . --harness pig

# Inspect or edit project config
cat aidlc.settings.json
node bin/aidlc config --project-dir . get
node bin/aidlc config --project-dir . set depth standard
```

For PiG, remember project trust (saved in `~/.pig/agent/trust.json`; see `/trust` and
`--approve`). Additional configuration and model-policy/onboarding guidance is available through
the `/aidlc` command and `extensions/adapters/config.ts`.

## Basic workflow

Start a workflow from a session:

```text
/aidlc Add a login form to the web app
```

The engine responds with typed directives (asks, stage steps, gates, reports) and the extension
enforces approval gates and continuation. Useful command flags:

```text
/aidlc --status                 # current stage/scope/progress
/aidlc --stage <slug>           # jump/route to a stage
/aidlc --phase <phase>          # route by phase
/aidlc --scope <scope>          # select workflow profile/scope
/aidlc --depth <minimal|standard|comprehensive>
/aidlc --test-strategy <minimal|standard|comprehensive>
/aidlc --project-type <greenfield|brownfield>
/aidlc --resume                 # resume an existing workflow
/aidlc compose <request>        # propose scope/depth/test-strategy, confirm before applying
/aidlc --help
/aidlc --version
```

AI-DLC requires recorded human approval at gates (the model cannot fabricate approval). To pause
and continue later, use the workflow's park/resume behavior and `/aidlc --resume`.

### Full AI-DLC documentation

This extension follows the upstream **AWS AI-DLC** methodology and documentation. For the complete
phase/stage/agent/gate reference, see:

- Upstream repository: <https://github.com/awslabs/aidlc-workflows>
- Upstream documentation: <https://awslabs.github.io/aidlc-workflows/>

Project-specific port documentation in this repo:

- [`UPSTREAM.md`](UPSTREAM.md) — pinned upstream snapshot and vendoring policy
- [`docs/DIVERGENCE-LOG.md`](docs/DIVERGENCE-LOG.md) — harness-forced adaptations and verification
- [`docs/REVENDOR.md`](docs/REVENDOR.md) — upstream re-vendor procedure
- [`docs/PACKAGING-TRUST.md`](docs/PACKAGING-TRUST.md) — packaging, validation and trust
- [`docs/GATE-GAPS.md`](docs/GATE-GAPS.md) — guard seam/gap record
- [`docs/PLUGINS.md`](docs/PLUGINS.md) — strict-additive plugin mechanism

## Development

```bash
node --test                                     # full Node test suite (no Bun required)
node scripts/revendor.mjs --check               # verify pinned snapshot/docs/manifest
node core/tools/aidlc-graph.ts compile --check  # compiled graph/scope-grid drift check
node scripts/catalogue-bun-api.mjs --check      # Bun API compatibility manifest check
bun scripts/generate-bun-golden.mjs --check     # optional dev/CI golden check
```

## Architecture

- `extensions/index.ts` — shared Pi-compatible default export extension factory.
- `extensions/adapters/` — conductor, guards, continuation, human-turn/approval, state/session,
  rules/sensors/gates, execution modes/dispatcher, construction/swarm, composer/plugins/team,
  bootstrap/doctor/config/packaging/status.
- `extensions/commands/` — `/aidlc` command parser and onboarding helpers.
- `harness/pi/manifest.ts`, `harness/pig/manifest.ts` — harness-specific data (layout, invocation,
  transport, limits).
- `compat/` — Bun→Node compatibility shim and markdown renderer used by vendored `core/`.
- `core/` — pinned upstream AI-DLC 2.12.0 snapshot (read-only except enumerated compatibility seams
  recorded in `core-compat-manifest.json`).
- `bin/aidlc` — standalone Node bootstrap/doctor/config/version CLI.
- `docs/` — port documentation, divergence log, re-vendor procedure and packaging/trust notes.

## License and attribution

The original AI-DLC methodology and vendored `core/` code are Copyright Amazon.com, Inc. or its
affiliates and licensed under MIT No Attribution (MIT-0); see [`LICENSE.upstream`](LICENSE.upstream)
and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). This is an unofficial port and is not
affiliated with or endorsed by AWS.

## Security

A retroactive `/gsd:secure-phase` audit was completed for all six milestone phases at ASVS level 1
(block-on threshold: high). All 78 unique threat-model rows are closed or documented as accepted
low-risk items, with `threats_open: 0` for every phase. Per-phase reports live under
`.planning/milestones/v1.0-phases/*-SECURITY.md`, and the milestone audit is recorded in
`.planning/milestones/v1.0-MILESTONE-AUDIT.md`.

## Known caveats

- Development/verification in this repository occurred with `/home/bdutta/.local/bin/pi` symlinked
  to `pig`; native `pi` in-process validation remains a documented manual step.
- GSD role dispatch (`gsd-executor`, `gsd-verifier`, `gsd-integration-checker`, etc.) was unavailable
  in the development environment; plan/execute/verify/audit work was performed inline with full
  automated test evidence.
