# Pitfalls Research

**Domain:** Porting AI-DLC (`awslabs/aidlc-workflows` 2.12.x, Bun-native `core/`) to pi/pig TypeScript/Node extensions
**Researched:** 2026-12-24
**Confidence:** HIGH (upstream source + PiG docs inspected directly; no external web research needed)

## Critical Pitfalls

### Pitfall 1: Assuming upstream `core/` runs unchanged under Node

**What goes wrong:** Importing `core/` verbatim crashes or silently misbehaves on Node ≥22.13. Bun-only APIs are pervasive: `Bun.stdin.text()`, `Bun.spawn`/`spawnSync`, `Bun.file()`, `Bun.JSONC.parse`, `Bun.TOML.parse`, `Bun.semver`, `Bun.sleep`, `Bun.which`, `Bun.markdown.render/html` (used for review/summary fingerprints — `aidlc-markdown.ts` throws if `Bun.markdown` is absent), `bun:ffi` `dlopen` in `aidlc-record-core.ts`/`aidlc-locks.ts`/`aidlc-usage.ts`, and `import.meta.main` entry guards. ~83 core files reference `Bun.`/`bun:`. Fingerprint drift from a Node markdown replacement would invalidate review receipts.

**Why it happens:** Upstream's distribution model is "generated Bun copy tree or native `aidlc` binary" — Node was never a supported runtime. The packager's invocation tokens (`{{INVOKE}}`) assume Bun or a native binary, not Node.

**How to avoid:** Inventory every Bun-only call before writing adapters; provide Node shims (`readFileSync`/`child_process`, a JSONC/TOML parser, semver check, `marked`/custom CommonMark parser) and *prove* fingerprint equivalence with golden tests against Bun-generated fixtures for `aidlc-markdown.ts`, `aidlc-locks.ts` (FFI lock internals → Node `fs.mkdir` EEXIST lock), and usage recording. Gate the port on a Bun-vs-Node differential test suite, not on "it loads".

**Warning signs:** `ReferenceError: Bun is not defined`; review receipts failing freshness after a Node reimplementation; `bun:ffi` imports surviving into the shipped bundle; doctor reporting a wrong `process.versions.bun` runtime.

**Phase to address:** Phase 1 — Runtime compatibility / core vendoring.

---

### Pitfall 2: Treating prompt-only gates as deterministic enforcement

**What goes wrong:** Reproducing gates only in the conductor skill prose. Upstream has 17 hooks, 6 of them *flow-altering*: `aidlc-continue-workflow` (Stop → `{"decision":"block"}`), `deliver-stage-rules` (PreToolUse prompt rewrite), and PreToolUse guards `plan-approval-guard`, `reviewer-scope`, `review-freeze`, `state-transition-guard` (exit 2 + stderr reason = tool call refused). Without a blocking pre-tool seam, code-generation proceeds before plan approval, reviewers read sibling units, reviewed artifacts are mutated after a terminal receipt, and lifecycle commands bypass `orchestrate report`.

**Why it happens:** Pi/pig have no Claude-style stdin hook contract. The port tends to wire the easy events (`session_start`, `turn_end`) and defer the hard blocking seam.

**How to avoid:** Map each flow-altering hook to a *blocking* host seam and verify it blocks in live tests: `tool_call` permission gate (pig) / pi equivalent for the four PreToolUse guards; a turn-end/`agent_settled` continuation check for Stop; input rewriting for `deliver-stage-rules` (or documented fallback: rules injected via `before_agent_start`/child-session brief, with the gap recorded). If a guard cannot hard-block, **omit its registration and document the gap** (upstream's own rule for hosts lacking a hard-block seam) — never wire a dead, advisory-only guard that looks enforced. Run all guard members even after one refuses (upstream `HOOK_GROUPS` semantics), not first-refusal-wins.

**Warning signs:** Tests pass but a live `edit`/`bash` call succeeds while plan approval is pending; guard code only logs; no test asserting the tool call is refused.

**Phase to address:** Phase 3 — Gate enforcement.

---

### Pitfall 3: Confusing `agent_end` with `agent_settled` for continuation

**What goes wrong:** Implementing `aidlc-continue-workflow` on `agent_end`/`turn_end` alone. PiG emits `agent_end` before retries/queued work; only `agent_settled` proves the run is done. Blocking too early loses the retry/queue; blocking on `turn_end` fires per-turn, not per-run, and can loop the model mid-stage.

**Why it happens:** `turn_end` is "usually enough" for UI, which misleads gate authors.

**How to avoid:** Drive continuation from `agent_settled` (with `aborted` handling), run `next` there, and honour upstream carve-outs: awaiting-approval/revising gates, conversational turns, fresh background-subagent entries, autonomy-choice offers, unattended (`AIDLC_UNATTENDED`) suppression rules, and the recursion cap (`stop_hook_active`, default 2 interactive / 8 autonomous Construction). Preserve "allow unknown directive kinds / diagnostic failures" fail-open behaviour.

**Warning signs:** Infinite continuation loops; continuation firing after an abort; gates re-presented while a retry is pending.

**Phase to address:** Phase 3 — Gate enforcement.

---

### Pitfall 4: No `Task`/`SubagentStart`/`SubagentStop` — child sessions are not drop-in subagents

**What goes wrong:** Assuming pi/pig child sessions (depth ≤ 8, D664) reproduce upstream dispatch semantics. Upstream relies on: `deliver-stage-rules` rewriting the dispatch brief (PreToolUse Task|Agent), `SubagentStart` injecting the active-stage rules bundle, `log-subagent`/`SubagentStop` recording `SUBAGENT_DISPATCHED`/`SUBAGENT_COMPLETED`, `subagent-inflight.json` background tracking, reviewer identity for `reviewer-scope`, and `agentFinishRecorded` ordering (review recorded before reviewer finished). Child sessions have no dispatch hook, no agent-type identity on tool calls, and no guaranteed completion ordering.

**Why it happens:** Child sessions look equivalent at the "spawn a session" level; the deterministic bookkeeping around them is the hard part.

**How to avoid:** Build an explicit dispatch layer: parent synthesises the brief with engine-resolved rules (from `deliver-stage-rules` logic, not LLM memory), records a dispatch record before spawn, and records completion on `agent_settled` of the child — never trusting child self-report. Enforce reviewer scope by construction (child session tool allowlist / cwd isolation / worktree) rather than by per-call identity matching, and document the residual gap. Cap nesting well below depth 8 (upstream swarm/mob/pipeline depth needs a budget, not the host max). Test ensemble evidence (`contributions/<agent>.md` with `**Collaborator:**` marker, `PIPELINE_LINK_COMPLETED`) end-to-end.

**Warning signs:** Reviewer verdicts recorded with no completion row; children reading sibling-unit paths; rule delivery "by prompt convention" with no test that the bundle reached the child.

**Phase to address:** Phase 4 — Subagents / pipelines / mob.

---

### Pitfall 5: Human-turn / approval authority reconstructed from LLM prose

**What goes wrong:** Gates pass because the conductor *says* the user approved. Upstream authority comes from the `record-human-turn` hook minting `HUMAN_TURN` + message records (`gate-words/`, `sessions/messages/<id>.json`) — presence/order only, never authenticated prose. Without a prompt-submit seam, plan-approval and stage gates lose their evidence chain (`--message <id>`, fingerprints, `PLAN_APPROVAL_RECORDED`).

**Why it happens:** Pi/pig expose prompt events, but mapping them to upstream's exact semantics (command-only turns marked `Reply: command`, host-generated turns, unattended suppression, swarm-worktree briefs) is fiddly.

**How to avoid:** Implement a `before_agent_start`/`input` handler that reproduces `record-human-turn` classification (typed vs host-generated, command-only vs reply, unattended/swarm-worktree suppression) and writes the same message-record shape the engine reads. Never let the LLM fabricate `--message` ids or approval text; engine validates the record. Test command-only, host-turn, and unattended cases explicitly.

**Warning signs:** Gates approvable with no recorded human turn; conductor citing approval from chat history; `next` accepting agent-retyped request text instead of the recorded line.

**Phase to address:** Phase 3 — Gate enforcement (with Phase 2 state work).

---

### Pitfall 6: State/resume corruption — audit-first atomicity and locks lost in port

**What goes wrong:** State file and audit shards disagree after a crash, double-fire, or concurrent session. Upstream invariants: audit emission *before* state mutation (fail → throw, no state change); per-intent/workspace mkdir-EEXIST locks with owner stamps + reaper; `aidlc-state.md` checkboxes `[ ] [-] [?] [R] [x] [S]` are the routing source; session bindings fail-closed when a UUID-backed workflow has no binding.

**Why it happens:** In-process Node extension state (module cache, D70 resets on session replacement in PiG) tempts keeping state in memory; concurrent parent+child sessions share `aidlc/` on disk.

**How to avoid:** Keep all durable state on disk via the upstream tools (no in-memory shadow state); preserve audit-first ordering and the mkdir lock with stale-lock reaping; make child sessions use worktree-scoped state or the parent lock, never write the main record concurrently. Add crash-resume tests: kill mid-`report`, reopen, verify `next` routes correctly and no duplicate `STAGE_STARTED`/`GATE_APPROVED` rows.

**Warning signs:** `doctor` drift reports; duplicate audit rows after reload; `[R]` treated as `[-]` on resume (re-executing a stage instead of re-presenting its gate); state file newer than its audit row.

**Phase to address:** Phase 2 — Engine & state machine.

---

### Pitfall 7: Compaction and session replacement wiping in-memory state / context

**What goes wrong:** After compaction (`PreCompact`/`validate-state`), `/new`, `/resume`, `/fork`, PiG resets extension processes (D70) — module-level state vanishes; Pi keeps module cache. The conductor's in-memory "current directive / rules-held" assumptions break, and `validate-state`'s `SESSION_COMPACTED` record is missed.

**Why it happens:** Assuming extension state survives session lifecycle.

**How to avoid:** Re-derive everything from disk on `session_start` (upstream `session-start.ts` injects workflow context from the record dir). Keep per-session state inside the factory, never module globals. Hook `session_before_compact`/`session_compact` to validate state and record `SESSION_COMPACTED`; re-inject active-stage rules after compaction. Test resume across a fresh process, not just in-process reload.

**Warning signs:** Behaviour differs between first session and resumed session; rules "held" claimed after compaction when they were dropped; `session_start` handlers depending on globals.

**Phase to address:** Phase 2 — Engine & state machine.

---

### Pitfall 8: Packaging/trust — project extensions silently not loaded

**What goes wrong:** Installing the extension as a *project* resource without project trust: PiG loads only global config until trusted (`trust.md`); print/JSON/RPC modes cannot show the prompt and default to untrusted. A `pi` block that declares only some members makes the package load *only* those — a missing member silently drops the extension/skill. PiG D57 refuses an unloadable install source; Pi reports success.

**Why it happens:** "Installed" ≠ "loaded". Trust, `pi` block membership, and `pig install --validate-only` are three separate gates.

**How to avoid:** Ship as a user-scoped package by default; document the trust step for project installs; use an explicit `pi` block listing every extension/skill/prompt member; validate with `pig install ./pkg --validate-only --json` and `pi` equivalent in CI for both harnesses. Bootstrap (`pi aidlc init` / `pig aidlc init`) must write harness-native layout (`.pi/` vs `.pig/` roots differ — D2) and must not assume a shared directory name.

**Warning signs:** `/aidlc` unknown on a fresh clone; package installs but extension absent; doctor passes on author's machine only.

**Phase to address:** Phase 5 — Packaging, trust & doctor.

---

### Pitfall 9: Fidelity drift — editing `core/` prose instead of using manifest/adapter seams

**What goes wrong:** "Fixing" stage names, gate semantics, or rule text locally. Upstream's contract: `core/` is harness-neutral; ports add harness names only in enumerated places (`ModelHarness`, `HARNESS_CLI`, doctor arms, `HOST_LABELS`, binding subsections) and use `harness/<name>/` manifests/adapters + `emit.ts` for structural divergence. Hand-edits fork the methodology and break the generator-determinism gate (`package.ts --check`).

**Why it happens:** A harness limitation looks like a methodology bug; patching core is the shortest path.

**How to avoid:** Vendor `core/` as read-only (pinned 2.12.x, MIT attribution retained); express harness differences via manifest fields (`harnessDir`, `rulesRename`, `directiveMaxBytes`, `questionOptions`, `hostShell`, `hookActivation`), one adapter translating host payloads to the Claude-shaped stdin contract, and per-harness binding subsections in protocol modules. Record every adaptation in a divergence log (upstream porting guide Step 4 bounded transform classes only). Re-vendor on upstream updates via diff review, not silent overwrite.

**Warning signs:** `core/` diffs beyond the enumerated name sites; stage/artifact names invented locally; no divergence log.

**Phase to address:** Phase 1 (vendoring) and Phase 6 (upgrade/fidelity audit).

---

### Pitfall 10: Missing harness-name registration points → doctor/config silently wrong

**What goes wrong:** A port that adds only `harness/pi/` + `harness/pig/` manifests still fails: `aidlc config` refuses a name missing from `modelHarness`; `harness.json` distribution check refuses unlisted names; doctor picks arms by harness directory/name and falls back to another harness's checks (e.g. opencode arm in `.aidlc`, or a Claude `settings.json` check) and a native trust row that fails. `startedInsideProject`, `hostShell`, `HOST_LABELS`, `HARNESS_CLI` probes, and per-harness protocol binding subsections are easy to miss because typecheck cannot see list-based registrations.

**Why it happens:** The porting guide's warning: "Some lists name the shipped harnesses where typecheck cannot see them."

**How to avoid:** Grep upstream for an existing harness id (`codex`, `.codex`) and add `pi`/`pig` beside it in *every* hit that applies; run `bun run typecheck` then re-grep. Add doctor arms for adapter/wiring presence and trust. Verify `aidlc config`, `next`, and `--doctor` live on both harnesses before claiming the port works.

**Warning signs:** Doctor reports problems the host never had; `config` rejects the harness; protocol files ship *all* harnesses' tool-binding subsections (missing `BINDING_HEADINGS` entry).

**Phase to address:** Phase 1 / Phase 5 (doctor).

---

### Pitfall 11: Directive size / question-option limits ignored

**What goes wrong:** Directives exceed the host's shell-result capture (upstream cap 28 KiB; Copilot declares `directiveMaxBytes: 19000`). Pi/pig may truncate long `next` output, dropping rule parts or the step the conductor must run. Structured-question boxes may show fewer than 5 options (Claude 4, Codex 3) — upstream `questionOptions` re-letters options A–E → A–X.

**Why it happens:** Assuming a "shell result" is unbounded and that a question UI accepts 5+ options.

**How to avoid:** Set `directiveMaxBytes` after live measurement of the host's truncation point (with margin for trailing newline); set `questionOptions` from the host's actual picker limit; ensure load-steering parts are cut to fit rather than dropped silently, and test a stage with a large rule bundle.

**Warning signs:** Conductor re-runs `next` because the printed step was truncated; questions with options beyond the picker limit render as "Other".

**Phase to address:** Phase 3 / Phase 4 (conductor & dispatch).

---

### Pitfall 12: Cross-process event / cancellation hazards (PiG subprocess runtime)

**What goes wrong:** Node extensions in PiG run as subprocesses over a wire protocol (D83): shared `pi.events` bus with cross-process timing/ordering gaps, foreign-object brand checks failing, `util.inspect` placeholders, and cooperative cancellation. Fire-and-forget side effects after handler return (timers, child processes) can outlive the request; `session_shutdown` handlers that wait on I/O keep the run alive (D85/D86).

**Why it happens:** Code written for Pi's in-process runtime assumes synchronous, same-process semantics.

**How to avoid:** Keep awaited work inside handlers and return errors; check `Context.Done()` between expensive steps; never start unowned background work from a handler. For `tool_call`/continuation handlers, treat cancellation as authoritative — a cancelled guard must not write audit rows. Test under both pi (in-process) and pig (subprocess) — a handler passing in pi can race in pig.

**Warning signs:** Intermittent double audit rows; guard blocks after user abort; tests green in pi, flaky in pig.

**Phase to address:** Phase 1 / Phase 3.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Prompt-only gates (prose enforcement) | Fast MVP | Gates unenforceable; plan-approval bypassable by any tool call | Never for plan-approval / reviewer-scope / review-freeze |
| LLM-reconstructed human turns | Avoids prompt-event plumbing | Approval evidence fabricated; audit trail untrustworthy | Never |
| In-memory workflow state | Simpler code | Resume/compaction breakage; audit/state divergence | Never (durable state must be on disk) |
| Editing vendored `core/` prose | Quick local fix | Fidelity drift; upgrade merge hell | Never — use manifest/adapter seams |
| Skipping `Bun.markdown` equivalence tests | Faster port | Review fingerprints silently invalid | Never |
| Child sessions without dispatch record | Simpler dispatch | Completion ordering / reviewer identity unprovable | Only in a clearly-marked prototype, not shipped |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Pi vs PiG event names | Assuming identical event surface | Verify against `events.md`/`extension-api.md` per host; adapter maps `session_start`/`tool_call`/`turn_end`/`agent_settled` |
| `tool_call` blocking | Treating it as advisory logging | Assert refusal in live tests; all guard members run even after a refusal |
| Child sessions (depth ≤ 8) | Nesting to the host max | Budget depth for swarm/mob/pipeline; record dispatch + completion on disk |
| Package `pi` block | Declaring a subset of resources | List every member; validate with `--validate-only` on both harnesses |
| Project trust | Assuming install = load | User-scope install by default; document `/trust` for project installs |
| Markdown fingerprints | Substituting any CommonMark parser | Golden-test Bun-vs-Node fingerprint equivalence for every receipt type |
| `aidlc` CLI naming | `pi aidlc init` = `pig aidlc init` | Harness-native CLI per host; config root differs (`.pi` vs `.pig`, D2) |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Running all guards as separate processes per tool call | GBs of memory on parallel stages (upstream issue #2066) | Single consolidated pre-tool registration / one handler evaluating all guard members | Parallel helper stages on small machines |
| Recomputing source fingerprints per report | Slow `next` on large workspaces | Reuse upstream bounded walk + cached listing; audit-first only | Large monorepos / many repos |
| Child sessions holding locks | Parent `next` stalls | Worktree-scoped state + parent lock discipline | Swarm/pipeline stages |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Trusting conductor-supplied approval text | Gates open without a human turn | Engine-validated message records only; `--message` ids checked against the record |
| Allowing child sessions unrestricted tools/cwd | Reviewer reads sibling units; state tampering | Tool allowlist + worktree isolation per dispatch; `state-transition-guard` equivalents on child tool calls |
| Shipping project extensions without trust guidance | Arbitrary code runs on clone | User-scope install; document trust decision; package validation in CI |
| Writing audit shards via LLM tools | Forged evidence | Tool-owned emitters only; guard refuses direct writes to `audit/` |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Silent gate failure (no human-turn seam) | User approves in chat, engine says "no reply on record" | Surface the missing-seam diagnosis in `--doctor`; map prompt events faithfully |
| Truncated `next` directive | Conductor loops, stage never advances | `directiveMaxBytes` measured live; cut steering parts, never the step |
| Wrong entry point (`/aidlc` vs `$aidlc`) | Command not found | Harness-native entry per host (pi: `/aidlc`; pig: `/aidlc`/`$aidlc` per host rules), documented in onboarding |
| Untrusted-project confusion | Extension appears "broken" on fresh clone | Doctor explains trust state; `pig status` marks ignored resources |

## "Looks Done But Isn't" Checklist

- [ ] **Gates:** Often missing a *blocking* seam — verify a live tool call is refused while plan approval is pending, and reviewer-scope/review-freeze refusals.
- [ ] **Human turns:** Often missing prompt-event plumbing — verify gates fail without a recorded human turn and pass with `--message` evidence.
- [ ] **Resume:** Often tested only in-process — verify fresh-process resume, compaction, and crash-mid-`report` recovery.
- [ ] **Subagents:** Often missing dispatch/completion records — verify `SUBAGENT_DISPATCHED`/`SUBAGENT_COMPLETED` and ensemble evidence on disk.
- [ ] **Fidelity:** Often missing divergence log — verify every harness adaptation is listed and `core/` diff is limited to enumerated name sites.
- [ ] **Packaging:** Often validated on one harness only — run `pig install --validate-only` and pi equivalent; test on a fresh clone with no trust decision.
- [ ] **Bun→Node:** Often "loads" but fingerprints differ — run Bun-vs-Node golden tests for markdown, locks, JSONC/TOML parsing.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| State/audit divergence | MEDIUM | Run `--doctor`; re-derive from audit shards; re-present open gate with `next` (gate-only, no re-execution) |
| Stale lock | LOW | Doctor surfaces leaked locks; clear stale lock dir after confirming no live owner; retry `next` |
| Forged/missing human turn | MEDIUM | Re-ask the gate; record the person's reply with `--message`; do not back-fill approvals |
| Bun-only code shipped | HIGH | Re-vendor with Node shims; re-run golden fingerprint tests; rebuild package |
| Fidelity drift in `core/` | HIGH | Restore vendored `core/` from pinned tag; re-express changes as manifest/adapter data |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Bun→Node runtime | Phase 1 | Bun-vs-Node golden tests; no `Bun.`/`bun:ffi` in shipped bundle |
| 2 Prompt-only gates | Phase 3 | Live refusal tests for all four PreToolUse guards + Stop continuation |
| 3 `agent_end` vs `agent_settled` | Phase 3 | Continuation fires once per run, incl. retry/abort cases |
| 4 Child-session dispatch | Phase 4 | Dispatch/completion records + reviewer isolation tests |
| 5 Human-turn authority | Phase 3 | Gate fails with no recorded turn; passes with `--message` |
| 6 State/audit atomicity | Phase 2 | Crash-resume test; doctor reports no drift |
| 7 Compaction/session replacement | Phase 2 | Fresh-process resume + compaction test |
| 8 Packaging/trust | Phase 5 | `--validate-only` on both harnesses; fresh-clone test |
| 9 Fidelity drift | Phase 1 / Phase 6 | `core/` diff limited to enumerated sites; divergence log complete |
| 10 Harness registration | Phase 1 / Phase 5 | `config` + `next` + `--doctor` live on pi and pig |
| 11 Directive/question limits | Phase 3 / Phase 4 | Large-rule-bundle directive fits; picker shows all options |
| 12 Cross-process hazards | Phase 1 / Phase 3 | Same gate tests pass in pi and pig subprocess runtime |

## Sources

- Upstream: `docs/harness-engineering/09-porting-to-a-new-harness.md` (manifest/adapter/emit contract, bounded transforms, doctor arms, registration lists)
- Upstream: `docs/reference/06-hooks-and-tools.md` (17 hooks, 6 flow-altering, `HOOK_GROUPS` single-registration, human-turn authority)
- Upstream: `docs/reference/12-state-machine.md` (three state machines, audit-first atomicity, locks, reviewer/ensemble guards)
- Upstream source: `core/hooks/*`, `core/tools/aidlc-*.ts` (Bun-only API inventory, `aidlc-markdown.ts`, `aidlc-locks.ts`, `aidlc-continue-workflow.ts`)
- PiG docs bundle: `extensions.md`, `extension-api.md`, `events.md`, `packages.md`, `trust.md`, `divergences.md` (D2, D57, D70, D83, D664, D85/D86; `agent_settled` vs `agent_end`; child sessions depth 8; trust semantics)

---
*Pitfalls research for: AI-DLC port to pi/pig*
*Researched: 2026-12-24*
