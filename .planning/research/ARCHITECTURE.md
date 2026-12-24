# Architecture Patterns

**Domain:** AI-DLC harness port — TypeScript/Node extension for `pi` and `pig` (upstream `awslabs/aidlc-workflows` 2.12.0)
**Researched:** 2026-12-24
**Confidence:** HIGH for upstream structure (verified in local source); MEDIUM for pi/pig seam details (tool_call blocking, CLI contribution, child-session semantics — verify in Phase 1)

## Recommended Architecture

"One core, many harnesses" — preserved. The upstream split (harness-neutral `core/` + thin `harness/<name>/` surfaces projected by `scripts/package.ts`) is kept, but the projection channel changes: instead of shell-launched Bun copy trees, pi/pig load a single TypeScript extension in-process (pi) or in an isolated Node subprocess (pig). The engine stays deterministic and host-neutral; all host variance is confined to one adapter layer.

```
┌─ Host (pi in-process / pig isolated Node subprocess) ─────────────────────┐
│  ┌──────────────────────────── Extension factory (shared) ───────────────┐ │
│  │  commands (/aidlc) · tools · event handlers (tool_call, turn_end,    │ │
│  │  agent_settled, session_start/shutdown, before_agent_start, compact) │ │
│  └──────┬──────────────┬──────────────┬──────────────┬──────────────────┘ │
│         │ guards       │ conductor    │ children     │ CLI / skills      │
│  ┌──────▼─────┐ ┌──────▼──────┐ ┌─────▼───────┐ ┌────▼──────────────┐   │
│  │ Guard      │ │ Conductor   │ │ Child-      │ │ bin/aidlc CLI ·   │   │
│  │ adapter    │ │ adapter     │ │ session     │ │ skills/aidlc/     │   │
│  │ (blocking) │ │ (directives │ │ dispatcher  │ │ (token-subst.)    │   │
│  └──────┬─────┘ └──────┬──────┘ └─────┬───────┘ └─────────┬─────────┘   │
└─────────┼──────────────┼──────────────┼───────────────────┼─────────────┘
          │              │             │                   │
┌─────────▼──────────────▼─────────────▼───────────────────▼──────────────┐
│  Vendored upstream core/ 2.12.0 (read-only + enumerated Bun→Node patch)  │
│  engine aidlc-orchestrate.ts · state · hooks/* logic · sensors · audit  │
│  stages/agents/scopes/rules/knowledge · graph compiler (stage-graph)    │
│  compat/bun-shim.ts: Node replacements for Bun.spawnSync/JSONC/TOML/... │
└─────────┬──────────────────────────────────────────────────────────────┘
          │  disk only — no in-memory shadow state
┌─────────▼──────────────────────────────────────────────────────────────┐
│  Project runtime tree (on disk)                                        │
│  aidlc/spaces/<space>/intents/<YYMMDD>-<label>/  aidlc-state.md, audit/│
│  harness dir (.pi/ or .pig/) + aidlc/ workspace, config, intents.json  │
└────────────────────────────────────────────────────────────────────────┘
```

### Component Boundaries

| Component | Responsibility | Communicates With |
|-----------|---------------|-------------------|
| **Extension factory** (`extensions/index.ts`) | Shared Pi-compatible `default export`; registers commands, tools, event handlers. Host-neutral — no pi/pig-specific calls except via adapters. | Adapters below; host `ctx` |
| **Guard adapter** (`adapters/guards.ts`) | Maps `core/hooks/*` guard logic (state-transition, plan-approval, reviewer-scope, review-freeze, deliver-stage-rules) onto blocking `tool_call` handlers; `agent_settled` continuation; `before_agent_start` human-turn recording. All guard members run even after a refusal. | Core hook logic, state machine, host events |
| **Conductor adapter** (`adapters/conductor.ts`) | Invokes engine `next`/`report`, forwards the single typed directive verbatim to the model; handles `--status/--stage/--phase/--scope/--resume` flags; re-injects active-stage rules after compaction. | Engine, host UI/prompts |
| **Child-session dispatcher** (`adapters/children.ts`) | Subagent/pipeline/mob stages via nested child sessions (depth budget < 8). Synthesises briefs with engine-resolved rules, records dispatch/completion on disk, enforces reviewer isolation by tool allowlist + worktree. | Host child-session API, core dispatch/audit tools |
| **Bun→Node shim** (`compat/bun-shim.ts`) | Node replacements for the enumerated Bun APIs used by ported tools only. No logic changes. | Core tools |
| **Vendored core** (`core/`) | Deterministic engine, stage graph, 14 agents, 11 scopes, rules, sensors, audit, state machine. Pinned 2.12.0; patches limited to Bun call sites + enumerated harness-name registrations. | All adapters (read-only) |
| **Bootstrap CLI** (`bin/aidlc`) | `init` / `doctor` / `version`; reuses `aidlc-init.ts` layout logic with a pi/pig manifest adapter. Exposed as `pi aidlc init` / `pig aidlc init` where supported, plus `/aidlc init` in-session fallback. | Core init/doctor tools, host CLI |
| **Manifest/adapter seams** (`harness/pi/`, `harness/pig/`) | Declarative per-host data: `harnessDir`, `INVOKE`, `directiveMaxBytes`, `questionOptions`, `hostShell`, hook-activation text — mirroring upstream `harness/<name>/manifest.ts`. | Packager/CLI, core registration lists |
| **Project runtime tree** | Durable on-disk truth: `aidlc/` workspace + intent record dirs (`aidlc-state.md`, `audit/*.md`), `intents.json`, harness dir. | Engine, guards, dispatcher |

**Hard boundary rules:** (1) Adapters never edit stage/gate semantics — only host payload translation. (2) Core is read-only except enumerated Bun patches and harness-name registrations (grep `codex`/`.codex` and add `pi`/`pig` beside it everywhere it applies). (3) No durable state in memory — everything re-derivable from disk on `session_start`.

## Data Flow

### Workflow Run (the main flow)

```
User: /aidlc <request>
  → command handler → engine `next` (read-only routing)
  → ONE typed Directive (JSON, validated) {kind: ask | print | run-stage | ...}
  → conductor relays directive verbatim; model performs the step
      (inline stage: model does the work in this session)
      (subagent/pipeline/mob: dispatcher spawns child sessions, records
       SUBAGENT_DISPATCHED, child writes artifacts, completion recorded on
       child agent_settled — never child self-report)
  → conductor runs engine `report` (audit-first, then state mutation)
  → agent_settled continuation re-runs `next` if work remains
  → approval gates: human reply recorded via before_agent_start
    (message record), engine validates --message id + fingerprints
```

### Gate Enforcement Flow

```
Model attempts tool call (write/edit/bash)
  → tool_call handler evaluates ALL guard members against aidlc-state.md
  → refusal (blocking verdict) + stderr reason; all members still evaluated
  → allowed calls proceed; sensor findings surface at the gate ritual
```

### Build Order (dependencies between components)

1. **Vendored core + Bun→Node shim** — everything depends on the engine running under Node. Gate on Bun-vs-Node differential tests (directives byte-identical; markdown/lock fingerprints equivalent).
2. **State machine + audit** (core tools, unchanged) — guards and dispatcher read state; build state before guards.
3. **Manifests + harness-name registrations + bootstrap CLI** — `init` writes the runtime tree the rest of the system assumes.
4. **Conductor + `/aidlc` command** — engine directives become usable; `--status`, `--resume`, redo/jump/fresh.
5. **Guard adapter** (tool_call blocking, human-turn recording, `agent_settled` continuation) — deterministic gates. Verify blocking live before claiming enforcement.
6. **Child-session dispatcher** — subagent/pipeline/mob; prototype one delegated stage first, then swarm/pipeline depth budget.
7. **Doctor + packaging** — validates the tree bootstrap wrote; `pi`/`pig` blocks, `--validate-only` on both hosts.

Later phases (composer, auxiliary skills, team claims/swarm, plugins) all sit on top of 1–6 and cannot start before them.

## Patterns to Follow

### Pattern 1: Engine-driven, prompt is UX only
**What:** The deterministic engine (`aidlc-orchestrate.ts`) decides *what* happens next; the conductor skill only forwards typed directives and relays human choices. Gates are enforced by host seams, not prose.
**When:** Always — this is the fidelity contract.
**Example:**
```typescript
// Adapter: run engine, validate, forward verbatim — never reinterpret
const directive = await runEngine(["next", ...flags], projectDir);
validateDirective(directive); // frozen aidlc-directive.ts contract
await ctx.prompt(directive.render()); // conductor relays, model acts
```

### Pattern 2: Adapter translates, core decides
**What:** One adapter per host seam converts host payloads to the upstream stdin/hook contract shape, then calls unchanged core logic. Harness differences live in manifest data, not in core edits.
**When:** Every new host feature (events, CLI naming, dir layout).
**Trade-offs:** Requires discipline to keep patches enumerated; pays off on upstream upgrades (re-apply patch set, diff-review).

### Pattern 3: Disk-first state, audit before mutation
**What:** All durable state lives on disk (`aidlc-state.md` + audit shards); `report` emits audit rows *before* mutating state, guarded by mkdir-EEXIST locks with stale-lock reaping. Sessions re-derive state on `session_start`; compaction triggers `validate-state` + `SESSION_COMPACTED` record.
**When:** Any state-affecting code path.
**Trade-offs:** Slightly more I/O than in-memory state; buys resume-across-sessions and crash recovery.

### Pattern 4: Child sessions as dispatch, with on-disk receipts
**What:** Parent synthesises the brief (rules from `deliver-stage-rules` logic, not LLM memory), records dispatch *before* spawn, records completion on child `agent_settled`. Reviewer isolation by construction (tool allowlist + worktree), not by per-call identity checks.
**When:** Subagent, pipeline, mob, and swarm stages.
**Trade-offs:** Slower than inline; buys reviewer blindness and real isolation.

## Anti-Patterns to Avoid

### Anti-Pattern 1: Prompt-only gates
**What:** Encoding approval gates as conductor-skill prose.
**Why bad:** The model can talk itself past a gate (upstream field report: code generated before plan approval). **Instead:** blocking `tool_call` handlers reusing `core/hooks/*`; if a guard cannot hard-block, omit it and document the gap — never ship an advisory guard that looks enforced.

### Anti-Pattern 2: Editing vendored `core/` prose
**What:** "Fixing" stage names, gate semantics, or rule text locally.
**Why bad:** Forks the methodology and breaks upstream upgrade path. **Instead:** manifest fields + adapter translation; record every adaptation in a divergence log.

### Anti-Pattern 3: In-memory workflow state / LLM-fabricated approvals
**What:** Caching state in module globals; letting the conductor cite chat history as approval.
**Why bad:** PiG resets extension processes on session replacement; approvals without recorded human turns are unprovable. **Instead:** disk-only state, re-derived on `session_start`; `before_agent_start` writes message records the engine validates.

### Anti-Pattern 4: Nesting child sessions to the host max (depth 8)
**What:** Using depth 8 as the design budget for swarm/mob/pipeline.
**Why bad:** Leaves no headroom for nested delegation inside a stage. **Instead:** budget depth per stage type (e.g. swarm ≤ 3, mob ≤ 4), serialize when the budget is exhausted, document the adaptation.

## Project Structure

```
package.json            # "pi": {extensions, skills, prompts}, "pig": {...}, engines.node >=22.13
extensions/
  index.ts             # default export factory (shared Pi API surface)
  adapters/
    guards.ts          # tool_call guards + agent_settled continuation + human turns
    conductor.ts       # engine invocation, directive forwarding, --status/--resume
    children.ts        # child-session dispatch, receipts, isolation
  compat/
    bun-shim.ts        # Node replacements for Bun APIs (enumerated patch set)
core/                  # vendored upstream 2.12.0 + Bun→Node patches (read-only otherwise)
harness/
  pi/  pig/           # manifest.ts each (harnessDir, INVOKE, limits, activation text)
bin/aidlc             # standalone Node CLI: init / doctor / version
skills/aidlc/         # conductor skill, token-substituted per harness
tests/                # node --test; Bun-vs-Node differential tests
```

**Rationale:** `extensions/` holds only host-facing code; `core/` is upstream-owned and frozen except the patch set; `harness/` holds declarative per-host data (upstream's pattern). No bundler — both hosts load `.ts` natively (Node ≥ 22.13 type-stripping).

## Runtime Tree Layout (project)

```
<project>/
├── aidlc/                              # workspace (committed)
│   └── spaces/<space>/
│       ├── intents.json                # intent registry
│       └── intents/<YYMMDD>-<label>/   # one record dir per intent
│           ├── aidlc-state.md         # per-intent state machine truth
│           ├── audit/*.md             # audit shards (per-clone)
│           └── <phase>/<stage>/*.md   # stage artifacts
├── .pi/  or  .pig/                    # harness dir (host-specific, D2)
│   └── extensions/, skills/, agents/  # projected assets from init
└── .gitignore / .gitattributes        # managed blocks written by init
```

## Integration Points

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Extension ↔ host | Pi-compatible API (`pi.on`, `registerCommand`, `registerTool`, `ctx.*`) | pi: in-process; pig: isolated Node subprocess over wire protocol. Keep handlers synchronous/awaited; no unowned background work; cancellation is authoritative. |
| Adapter ↔ core | Direct function calls / `child_process` spawn of core tools | Engine composes sibling tools by spawning; preserve `exitCode`/stderr verbatim. |
| Guards ↔ state | Read `aidlc-state.md` + audit shards | Guards are read-only; only `report` mutates state. |
| Dispatcher ↔ child sessions | Host child-session API (depth ≤ 8) | Parent records dispatch/completion; child never self-reports. |
| CLI ↔ core | `bin/aidlc` invokes `aidlc-init.ts`/`aidlc-doctor.ts` logic | `pi aidlc init`/`pig aidlc init` contribution is best-effort; standalone CLI + `/aidlc init` are the guaranteed fallback. |
| Package ↔ hosts | `pi` block (extensions/skills/prompts), additive `pig` block | List *every* member — a partial block silently drops resources. Validate with `--validate-only` on both hosts; project installs need trust. |

## Scalability Considerations

This is a local, single-user CLI extension — no server to scale. The relevant "scale" axes are workspace size and parallelism:

| Concern | Small project | Large monorepo / swarm |
|---------|---------------|------------------------|
| Guard cost per tool call | Negligible | Single consolidated `tool_call` handler evaluating all guards in one pass — never spawn a process per guard |
| Engine `next` latency | Instant | Bounded workspace walk + cached listing; audit-first only on `report` |
| Parallel stages | Inline fine | Child sessions with worktree-scoped state + parent lock discipline; batch checkpoints |

**First bottleneck:** child sessions holding the parent lock during swarm stages — fix with worktree-scoped state. **Second:** unbounded directive output truncating the conductor's step — fix with measured `directiveMaxBytes` (cut steering parts, never the step).

## Sources

- Upstream source (source of truth): `/tmp/aidlc-workflows` v2.12.0 — `core/tools/aidlc-orchestrate.ts` (engine: composes sibling tools, emits one validated directive), `core/hooks/*` (17 hooks, 6 flow-altering), `core/tools/aidlc-lib.ts` (`harnessDir()`, workspace layout), `harness/codex/manifest.ts` + `scripts/package.ts` (manifest/projection contract), `docs/harness-engineering/09-porting-to-a-new-harness.md`, `docs/reference/01-architecture.md` (spaces/intents layout).
- PiG docs bundle `bundle-210a9800c35a6b1c`: `extensions.md`, `extension-api.md`, `events.md` (`agent_settled` vs `agent_end`), `packages.md` (`pi` + additive `pig` blocks), `additive-features.md` (child sessions, depth ≤ 8), `divergences.md` (D2, D57, D70, D83, D664).
- `.planning/research/STACK.md`, `FEATURES.md`, `PITFALLS.md` (Bun→Node patch set, guard mapping, pitfall-to-phase mapping).

---
*Architecture research for: AI-DLC extension for pi and pig*
*Researched: 2026-12-24*
