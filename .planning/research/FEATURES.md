# Feature Landscape

**Domain:** AI-DLC (AI-Driven Development Life Cycle) harness port — TypeScript/Node extension for `pi` and `pig`
**Researched:** 2026-12-24
**Confidence:** HIGH (upstream source at `/tmp/aidlc-workflows`, v2.12.0, commit `3ddf616`; code is source of truth over docs)

> Scope note: this is a *faithful port*, not a new methodology. "Table stakes" therefore means upstream behaviour users of the 7 existing harnesses (Claude Code, Codex, Kiro CLI/IDE, Cursor, opencode, Copilot) already expect. Any divergence from upstream is a harness limitation, documented — never a design choice. Source counts verified from local files: 33 stages, 14 agents, 11 scopes, 6 sensors, 20 hook scripts, 5 auxiliary skills, ~136 core tools.

## Table Stakes

Features users expect. Missing = product feels incomplete / not AI-DLC.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| `/aidlc <request>` entry point | Upstream's sole entry point; bare `/aidlc` resumes, freeform proposes a plan, named scope starts directly | MEDIUM | Flags: `--status`, `--stage`, `--phase`, `--scope`, `--depth`, `--test-strategy`, `--project-type`, `--resume`, `--help`, `--version`, `compose`. Pig: `$aidlc` if harness requires it. Conductor skill forwards engine directives. |
| Engine-driven orchestration | Deterministic routing, not prompt improvisation — the core value | HIGH | Reuse `core/tools/aidlc-orchestrate.ts` (`next`/`report`/`status`); typed directives (`ask`/`print`/`run-stage`/…), not free-text. Conductor (`skills/aidlc/SKILL.md`) must forward verbatim. |
| 5 phases, 33 stages | Initialization (3), Ideation (7), Inception (9), Construction (7), Operation (7) | HIGH | Stage names/artifacts/gates exactly upstream. Skip/conditional/ALWAYS membership comes from scope frontmatter, compiled `scope-grid.json` — do not hand-code stage lists. |
| 11 workflow profiles (scopes) | `classic` (implicit default), `feature`, `enterprise`, `express`, `mvp`, `poc`, `bugfix`, `refactor`, `infra`, `security-patch`, `workshop` | MEDIUM | Depth/test-strategy defaults per scope; `--depth`/`--test-strategy` override. Composer scores plans against scope. |
| 14 agents | 11 domain experts (architect, product, design, developer, devsecops, quality, delivery, aws-platform, operations, pipeline-deploy, compliance) + 2 reviewers (product-lead, architecture-reviewer) + composer | HIGH | Persona + knowledge layers per agent (`core/knowledge/<agent>/`). Reviewer scope/restrictions enforced by guard, not prompt. |
| Deterministic approval gates | Human approval per stage; Plan Approval (Construction); phase-boundary verification | HIGH | Gate patterns: 2-option (Construction/Operation), conditional approve-and-add (Ideation/Inception), final-stage gate 4.7, build-and-test loop-back. Enforced via `tool_call` blocking + `turn_end` continuation, not prompt convention. |
| Pre-tool guards (fences) | state-transition, plan-approval, reviewer-scope, review-freeze, deliver-stage-rules | HIGH | Map upstream `core/hooks/*-guard.ts` onto pig/pi `tool_call` handlers. Review-freeze: reviewer cannot write artifacts it reviews. |
| On-disk state + resume | `aidlc/spaces/<space>/intents/<YYMMDD>-<label>/aidlc-state.md`, state version 8/9, audit shards | HIGH | Bare `/aidlc` = `next --resume`; pick-one-of-many-open-intents prompt; parked workflows unpark first; redo/jump/fresh via `report --result resumed`. Must survive session end, compaction. |
| Required artifacts per stage | Stage `produces[]`/`consumes[]`; artifact vocabulary, upstream-coverage sensor | MEDIUM | Written to `aidlc/` workspace tree; missing/invalid artifacts block advancement (`aidlc-validate.ts`, `aidlc-validity.ts`). |
| Sensors | 6 deterministic sensors: claim-sources, linter, required-sections, traceability, type-check, upstream-coverage | MEDIUM | Per-stage `sensors:` frontmatter; findings surface at gate ritual. Toggleable per intent (`--sensors on|off`, `AIDLC_DISABLE_SENSORS`). |
| Audit trail | Every stage/gate/tool event recorded; read-only audit commands | MEDIUM | `aidlc-write-audit-log`, `aidlc-audit.ts`; shards under intent dir. Team write-protection (claims/releases). |
| Rules / knowledge layers | Phase rules, active-space memory, learnings ritual | MEDIUM | `aidlc-deliver-stage-rules` delivers substantive rules as content before each stage; practices-discovery promotes to `memory/{project,team}.md`. |
| Execution modes: inline / subagent / pipeline / mob | 29 inline, 2 subagent (hub-and-spoke), 1 pipeline (2-link reverse-engineering), 1 mob (User Stories) | HIGH | Non-inline modes need child sessions (pig depth ≤ 8) / pi child mechanism. Mutually-blind spokes, ordered pipeline hops, mob parallel contributions + objection round. Document any gap. |
| Construction: Units, checkpoints, swarm | Unit-major (serial) or stage-major + swarm (parallel dependency-ready Units, batch checkpoint) | HIGH | `aidlc-unit*.ts`, `aidlc-swarm*.ts`, `aidlc-bolt.ts`; walking-skeleton checkpoint; Plan Approval per Unit; halt-and-ask on failure. |
| Bootstrap / config | `pi aidlc init` / `pig aidlc init` writes harness runtime tree + `aidlc/` workspace, config, state layout | HIGH | Upstream `aidlc config` is transactional; here CLI-contributed command (if harness supports) + in-session fallback. Includes `.gitignore`/`.gitattributes` managed blocks, model policy, flags. |
| `/aidlc --doctor` | Diagnoses install tree, hooks, trust, providers, state version | MEDIUM | Upstream `aidlc-doctor.ts` + `aidlc-workspace-doctor.ts`; pig must detect hook-activation equivalents (no hooks — extension events instead). |
| Session lifecycle hooks | session-start context (resume hint), session-end, compaction validation | MEDIUM | Map to `session_start`/`session_shutdown`/compaction events. PreCompact validate-state equivalent before compaction. |
| Interaction modes / questions | Structured asks (2–3 options + "None"), answer-mode, human-turn authority | MEDIUM | Questions are engine-typed, not free-form; protected question responses. Unattended mode (`AIDLC_UNATTENDED=1`) skips human-presence checks. |
| Dual-harness single codebase | One TS/Node codebase for pi (in-process) and pig (isolated Node subprocess, Pi-compatible API) | HIGH | Shared `default export` factory; small adapters for CLI naming (`pi aidlc init` vs `pig aidlc init`), event/seam differences. |
| Upstream `core/` reuse, MIT attribution | Fidelity + maintenance via re-applying Bun→Node patches | MEDIUM | Pinned vendored snapshot; license/attribution files preserved. No clean-room rewrite. |
| Status line / task tracking | Stage progress visible; per-unit task naming | LOW | Pig UI status/widgets; `aidlc-statusline.ts` equivalent. |

## Differentiators

Features that set the product apart. Not expected, but valued.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| First pi/pig AI-DLC port | No official extension exists for either harness; fills a real gap in the "one core, many harnesses" set | MEDIUM | Marketing/adoption advantage; document as harness #8/#9. |
| Gates enforced by host seams, not prompts | `tool_call` blocking + `turn_end` continuation makes gates *deterministic* even if the model misbehaves — stronger than upstream's hook-only enforcement on some harnesses | HIGH | The fidelity story: "same semantics, enforced at the host seam." Test with adversarial prompts. |
| Child-session delegation with isolation | Nested sessions (depth ≤ 8) give subagent/pipeline/mob stages real isolation + rule delivery, closer to upstream Task semantics than a prompt-only emulation | HIGH | Needs receipts (`aidlc-log.ts link`), repo-scoping, retry on failure. Falls back to inline only where depth exhausted — document. |
| Node-first portability layer | Bun→Node shim lets pi/pig users install without Bun; upstream users still get Bun build tooling in dev | MEDIUM | Differential test: engine directives byte-identical vs Bun reference. |
| Auxiliary skills: issue-report, knowledge, outcomes-pack, replay, session-cost | Power-user utilities upstream ships; replay/cost give auditability few tools offer | LOW–MEDIUM | Ship after core lifecycle; replay re-runs a recorded intent; session-cost shows token/cost ledger. |
| Composer (`/aidlc compose`) | Adaptive plan tailoring beats fixed scope choice for mixed work | MEDIUM | Composer agent proposes scope/depth/test-strategy; human confirms at scope-confirm gate. |
| Team / multi-repo support | Claims/releases, home claims, multi-repo pipeline chains — differentiator vs single-user workflow tools | HIGH | `aidlc-locks.ts`, `aidlc-worktree.ts`; only after solo flow works. |
| Plugin mechanism (v1.x) | Strict-additive plugins (new stages/agents/scopes/sensors, additive contributions) let teams extend without forking core | HIGH | Upstream `aidlc-plugin*.ts` composer; pig/pi need a host-plugin projection. Defer until core stable. Reference: `plugins/test-pro/`. |
| Onboarding / config lifecycle | Guided first-run, model policy, trust/provider diagnostics — lowers adoption friction vs raw `aidlc config` | MEDIUM | `core/templates/onboarding.md`; harness-native wording. |
| `--status` validity advisory | Detects finished stages gone stale (upstream-coverage) and names the check | LOW | Cheap, high trust signal. |

## Anti-Features

Features to explicitly NOT build.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| Inventing new phases/stages/gates | Breaks fidelity — the project's core value is reproducing upstream exactly | Port upstream definitions verbatim; document only harness-forced adaptations |
| Clean-room reimplementation of the engine | 33-stage state machine + 136 tools; reimplementing loses fidelity and doubles maintenance | Vendor pinned `core/`, apply minimal Bun→Node patches |
| Prompt-only gates (no host enforcement) | Model can talk itself past a gate; upstream explicitly makes gates deterministic | Wire `tool_call`/`turn_end` guards; prompt text is only the UX layer |
| Porting to Claude/Codex/Kiro/Cursor/Copilot/opencode | Out of scope; upstream already serves them; dilutes pi/pig quality | Pi + pig only; reuse upstream's `core/` for both |
| Requiring Bun on end-user machines | Pi/pig guarantee Node ≥ 22.13, not Bun | Node-first shim; Bun only in dev/CI |
| Free-form "AI decides the workflow" mode | Undermines prescriptive methodology; scope/depth must come from scopes/composer | Use engine routing + composer; freeform only as input to scope-confirm |
| Skipping sensors/audit for speed | Sensors + audit are table stakes; "fast" mode that drops them is not AI-DLC | Keep sensors/audit always-on; offer `--sensors off` as explicit opt-out, not default |
| Native Task/subagent emulation via prompt alone | No isolation, no receipts, reviewer contamination (reviewer sees its own work) | Child sessions; inline fallback only when depth exhausted, documented |
| Plugin marketplace / distribution infra | Upstream runs no distribution infra; git + semver tags suffice | Ship plugin *mechanism* only; users host their own plugin repos |
| Changing artifact names / stage slugs | Slugs are identity (jumps, scope-grid, audit); renaming breaks resume + cross-harness compatibility | Keep upstream slugs exactly; harness adapters map only host surfaces |
| Web UI / cloud sync for state | On-disk `aidlc/` state is the design; cloud adds privacy/sync complexity | Local files only; git is the sync mechanism |

## Feature Dependencies

```
Engine (aidlc-orchestrate) ──requires──> Vendored core + Bun→Node shim
    └──requires──> Conductor skill (directives forwarding)
        ├──requires──> Guard fences (tool_call + turn_end)
        │     └──requires──> State machine (aidlc-state)
        ├──requires──> Execution modes (child sessions)
        │     └──enhances──> Agents / knowledge layers
        └──requires──> Sensors + audit (gate ritual)
Bootstrap (aidlc init) ──requires──> Engine + config diagnostics
    └──enhances──> Doctor (validates what bootstrap wrote)
Doctor ──requires──> State machine + config
Composer ──requires──> Scopes + engine
Construction Units/swarm ──requires──> Execution modes + guards + sensors
Plugins ──requires──> Engine graph compile + bootstrap (install-time compose)
    └──conflicts──> (nothing) — additive only; must never override core
Auxiliary skills ──requires──> Audit trail + state (replay/cost read records)
```

### Dependency Notes

- **Everything requires the engine + shim first.** No stage, gate, or sensor can be tested before `aidlc-orchestrate.ts` runs under Node.
- **Guards require state.** Fences read `aidlc-state.md`/audit; build state machine before guards.
- **Execution modes require child sessions.** Subagent/pipeline/mob cannot be faked by inline prompting without losing reviewer blindness — phase-order them after the child-session adapter.
- **Doctor requires bootstrap.** Doctor validates artifacts bootstrap creates; ship bootstrap first.
- **Plugins require graph compile.** Plugin stages join the stage graph at install-time compose; graph compiler must exist first.
- **Team/swarm requires solo flow.** Multi-repo claims and swarm batches assume solo Unit flow is correct.

## MVP Definition

### Launch With (v1)

Minimum viable product — what's needed to validate fidelity on pi + pig.

- [ ] Vendored `core/` + Bun→Node shim, differential-tested engine — everything depends on this
- [ ] `pi aidlc init` / `pig aidlc init` bootstrap + `/aidlc` conductor + guards + state/resume
- [ ] All 5 phases / 33 stages, 11 scopes, 14 agents, sensors, audit — at least the `classic`/`feature` paths end-to-end, ideally all scopes
- [ ] Inline + child-session execution modes (subagent/pipeline/mob), Construction Units (unit-major), checkpoints, Plan Approval
- [ ] `/aidlc --doctor`, `--status`, `--resume`, redo/jump/fresh
- [ ] Dual-harness (pi + pig) from one codebase

### Add After Validation (v1.x)

- [ ] Stage-major + swarm Construction, team claims/releases, multi-repo — trigger: solo flow validated
- [ ] Composer (`/aidlc compose`) full fidelity, auxiliary skills (replay, session-cost, knowledge, issue-report, outcomes-pack) — trigger: core lifecycle stable
- [ ] Onboarding/config lifecycle (model policy, flags, trust/provider diagnostics) — trigger: bootstrap in use
- [ ] Plugin mechanism — trigger: graph compile + bootstrap stable; only if demand appears

### Future Consideration (v2+)

- [ ] Full team/swarm hardening, walking-skeleton automation — defer until solo + team basics proven
- [ ] Harness-native plugin marketplace integration — defer; git-hosted plugins suffice
- [ ] New methodology features — never (fidelity constraint); upstream changes are ported, not invented

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Engine + shim | HIGH | HIGH | P1 |
| Bootstrap + `/aidlc` + conductor | HIGH | HIGH | P1 |
| Gates/guards + state/resume | HIGH | HIGH | P1 |
| 33 stages / 11 scopes / 14 agents | HIGH | HIGH | P1 |
| Sensors + audit + rules | HIGH | MEDIUM | P1 |
| Child-session execution modes | HIGH | HIGH | P1 |
| Construction Units + checkpoints | HIGH | HIGH | P1 |
| Doctor / status / resume | HIGH | MEDIUM | P1 |
| Composer | MEDIUM | MEDIUM | P2 |
| Auxiliary skills | MEDIUM | LOW | P2 |
| Swarm + team/multi-repo | MEDIUM | HIGH | P2 |
| Onboarding/config lifecycle | MEDIUM | MEDIUM | P2 |
| Plugins | LOW (v1) | HIGH | P3 |
| Plugin marketplace | LOW | HIGH | P3 |

**Priority key:** P1 must have for launch · P2 should have, add when possible · P3 nice to have.

## Competitor Feature Analysis

Competitors here are *other harness ports of the same methodology* (not different products) — fidelity parity is the bar.

| Feature | Upstream (Claude/Codex/Kiro/Cursor/opencode/Copilot) | This Port (pi/pig) |
|---------|--------------------------------------------------------|---------------------|
| Entry point | `/aidlc` (Codex: `$aidlc`) | `/aidlc` / `$aidlc` as harness requires |
| Gates | Hook-enforced (PreToolUse/Stop) | Host-seam enforced (`tool_call`/`turn_end`) — equivalent or stronger |
| Subagents | Native Task tool | Child sessions (depth ≤ 8) — adaptation, documented |
| Install | Native `aidlc` binary / copy runtime | Package + `pi/pig aidlc init` |
| Runtime | Bun (dev) / native binary | Node ≥ 22.13 only |
| Plugins | Host-plugin projection per harness | Pi/pig projection (v1.x) |

## Sources

- Upstream source (source of truth): `/tmp/aidlc-workflows` — `core/` (agents, scopes, sensors, hooks, tools, aidlc-common/stages, skills), `harness/{claude,codex,copilot,cursor,kiro,kiro-ide,opencode}/`, `plugins/test-pro/`, v2.12.0.
- Upstream docs (verification only): `docs/guide/04-phases-and-stages.md`, `docs/reference/03-orchestrator.md`, `06-hooks-and-tools.md`, `07-sensor-system.md`, `12-state-machine.md`, `18-plugin-mechanism.md`, `docs/harness-engineering/09-porting-to-a-new-harness.md`, `10-authoring-a-plugin.md`.
- PiG docs bundle: `extensions.md`, `events.md`, `commands.md`, `skills.md`, `extension-api.md`, `additive-features.md` (child sessions depth ≤ 8).
- `.planning/PROJECT.md`, `.planning/research/STACK.md` (Bun→Node shim, dual-harness API).

---
*Feature research for: AI-DLC extension for pi and pig*
*Researched: 2026-12-24*
