---
phase: 01
slug: core-vendoring-node-runtime
researched: 2026-12-24
confidence: high
---

# Phase 1 Research: Core Vendoring & Node Runtime

## Objective

Establish the foundation for the AI-DLC port: a pinned, read-only vendored snapshot of
`awslabs/aidlc-workflows` `core/` 2.12.x, an enumerated Bun→Node compatibility shim that lets
the ported core tools run on Node ≥ 22.13 without Bun installed, differential/golden tests that
prove Bun-equivalent behavior, and one dual-harness extension package that loads on both `pi`
and `pig` with a minimal smoke command.

## Verified Environment Facts

| Item | Finding | Evidence |
|------|---------|----------|
| Upstream checkout | Available locally at `/tmp/aidlc-workflows`, commit `3ddf616bceee11076d34d7617dadbbd5a9741282`, short `3ddf616` | `git rev-parse HEAD` |
| Upstream version | `AIDLC_VERSION = "2.12.0"` in `core/tools/aidlc-version.ts` | file read |
| Upstream license | MIT No Attribution (`MIT-0`) in root `LICENSE`; copyright Amazon.com | `LICENSE` |
| Node | Local `v24.15.0`; target floor `>= 22.13` (native type stripping) | `node --version` |
| Bun | Local `1.3.13`; dev/CI reference only, not a runtime prerequisite | `bun --version` |
| Harnesses | `pig` binary at `/home/bdutta/.local/bin/pig`; `pi` is a symlink to `pig` in this environment | `ls -la`, `readlink -f` |
| `core/` scale | 83 files reference `Bun.` or `bun:`; 12 core tool files carry `#!/usr/bin/env bun` shebangs | grep inventory |
| Agents/scopes | 14 agent personas in `core/agents/`, 11 scopes in `core/scopes/`, 6 sensors in `core/sensors/` | directory listing |

Important environment caveat: because this machine's `pi` slot is a symlink to `pig`, Phase 1 must
not infer harness identity from the executable name alone. The extension must detect harness from
explicit host context/config/environment and the factory must be testable with a fake Pi-compatible
host object. True dual-harness validation in this environment is: (a) in-process Node import and
factory invocation against the Pi canonical API surface, and (b) `pig` isolated Node extension
loading/validation. Any real-`pi` binary validation is a documented test gap until run on a host
with native `pi` installed.

## Bun API Inventory (Vendored `core/` Snapshot)

Measured with `grep -rhoE '\bBun\.[A-Za-z0-9_]+' core | sort | uniq -c`:

| API | Call sites | Node replacement strategy |
|-----|-----------:|---------------------------|
| `Bun.spawnSync` | 34 | `node:child_process.spawnSync`; preserve `exitCode`, `stdout`, `stderr` string/buffer semantics and stderr passthrough |
| `Bun.sleepSync` | 24 | `Atomics.wait` on a `SharedArrayBuffer` (synchronous, interruptible only by timeout) |
| `Bun.markdown` | 24 | Compatibility renderer with golden fingerprint equivalence; **highest-risk surface** — `aidlc-markdown.ts` throws without `Bun.markdown` and review receipts depend on byte-identical HTML/analysis output |
| `Bun.stdin` | 19 | `node:process.stdin` (read all chunks; sync/async helpers preserve `await Bun.stdin.text()`) |
| `Bun.JSONC` | 10 | Comment + trailing-comma stripper or a parser-based JSONC implementation; must not corrupt strings containing `//` |
| `Bun.TOML` | 9 | `smol-toml` (already upstream devDependency 1.9.1), promoted to runtime dependency |
| `Bun.spawn` | 8 | `node:child_process.spawn` (event/stream semantics, exit code propagation) |
| `Bun.semver` | 4 | Small semver compare/satisfies implementation or `node:semver`-free portable helper |
| `Bun.which` | 2 | `PATH` scan / `child_process` lookup |
| `Bun.version` | 2 | Shim runtime version string (e.g. report Node compatibility version) while never claiming a Bun runtime for doctor checks |
| `Bun.YAML` | 1 | Minimal YAML parser or targeted replacement for that call site (audit use before choosing) |
| `Bun.stringWidth` | 1 | Terminal width helper (strip ANSI / use `String.length` fallback or small wcwidth implementation) |
| `Bun.sleep` | 1 | `setTimeout` Promise wrapper |
| `Bun.main` | 1 | `import.meta.url` / entry-guard replacement |
| `Bun.Glob` | 1 | `node:fs.globSync` (Node ≥ 22.13) |
| `Bun.file` | 1 | `node:fs` read/write equivalents |

Additional Bun-only constructs:

- **`bun:ffi` (`dlopen`, `FFIType`, `Pointer`, `ptr`)**: 3 files — `core/tools/aidlc-locks.ts`,
  `core/tools/aidlc-record-core.ts`, `core/tools/aidlc-usage.ts`. Locks must be re-expressed with
  portable Node filesystem primitives (`mkdir` EEXIST lock directories with owner stamps and stale
  reaping) while preserving upstream lock file names/records and observable lock behavior.
- **`#!/usr/bin/env bun`**: 12 core tool entry files; replace with `#!/usr/bin/env node` only in the
  enumerated vendored copies that are actually launched under Node.
- **`import.meta.main`**: entry-point guard used by hooks/tools. Node ≥ 22.13 supports or can be
  shimmed (verify exact Node behavior; otherwise compare `process.argv[1]` resolved against
  `import.meta.url`).
- **`core/markdown.d.ts`**: type declarations for `Bun.markdown`; shim must match the used subset.

## Vendoring Strategy

1. Copy upstream `core/` into the extension repository at `core/` from commit `3ddf616` with no
   semantic edits beyond an enumerated patch set. Include `LICENSE` (or `core/LICENSE` +
   repository `THIRD_PARTY_NOTICES.md`) with MIT-0 attribution, `UPSTREAM.md`/manifest recording
   repository, version `2.12.0`, commit `3ddf616`, license, and vendoring date.
2. Generate `core-compat-manifest.json` (or `.md` machine-readable manifest) listing every Bun API
   call site (file, line, symbol, chosen shim, test coverage) and every patched file. This is the
   compatibility patch manifest required by Success Criterion 4 and CORE-02.
3. Prefer a **central shim module** (`compat/bun-shim.ts` or `core/compat/bun.ts`) exposing a
   `Bun`-compatible namespace plus minimal import-path patches at call sites (e.g. replacing
   `bun:ffi` imports, entry shebangs, `import.meta.main`). Keep the patch diff reviewable and
   re-applicable for re-vendoring (CORE-04 re-vendor procedure begins here, completed in Phase 6).
4. Do not patch stage/gate semantics or methodology prose. Only Bun call sites, runtime guards,
   entry shebangs, and enumerated harness-name registrations are allowed.

## Fingerprint-Sensitive Surfaces (Require Golden/Differential Proof)

1. **Markdown rendering/analysis** — `core/tools/aidlc-markdown.ts` uses `Bun.markdown.render`
   callbacks and `Bun.markdown.html` to derive visible-line projections, table/container repairs,
   and fingerprint probes. Golden tests must run the same fixture corpus through Bun (reference)
   and Node (shim) and compare emitted HTML, serialized tree, visible-line projections, and
   fingerprints byte-for-byte. If the Node implementation cannot match edge cases, record the
   divergence explicitly (Phase 6 divergence log) and fail tests rather than silently drifting.
2. **Locks** — `core/tools/aidlc-locks.ts` uses `bun:ffi` and `Bun.sleepSync`. Differential tests
   should compare lock acquisition/contention/stale-reaping behavior and emitted lock metadata
   between Bun reference and Node shim.
3. **Usage records / record core** — `core/tools/aidlc-record-core.ts` and `core/tools/aidlc-usage.ts`
   import `bun:ffi`; verify record shapes, hashing, and usage folding match under both runtimes.
4. **Engine directives** — `core/tools/aidlc-orchestrate.ts` must emit byte-identical directive JSON
   for a representative fixture project under Node vs Bun (normalize only environment-specific
   paths/timestamps via fixture controls if unavoidable; document any normalization).

## Dual-Harness Extension Shape

From `STACK.md` and PiG docs bundle (`/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/`):

- Pi/PiG canonical extension API: one TypeScript default-export factory registering commands,
  tools, and event handlers (`pi.on`, `pi.registerCommand`, `pi.registerTool`). Pi loads TS
  in-process; PiG bridges the same Pi-compatible API to an isolated Node subprocess
  (`extensions.md`, `extension-api.md`).
- PiG discovery: `~/.pig/agent/extensions`, trusted `<cwd>/.pig/extensions`, configured Package
  extension members; folders with `index.ts`/`index.js` or `pi.extensions` in `package.json`.
  Project extensions require project trust.
- Package manifest: `package.json` with `"pi": { "extensions": ..., "skills": ... }` (explicit
  members) and additive `"pig"` block where needed; `engines.node >= 22.13`.
- Phase 1 scope is deliberately minimal: one extension package that loads with a minimal smoke
  command (e.g. `/aidlc --version` or `/aidlc smoke`) on both hosts, with the shared factory and
  harness adapter seams scaffolded. Full `/aidlc` flags, bootstrap, doctor and packaging validation
  belong to Phase 5.
- Because both hosts are Node/TS compatible, keep runtime dependencies minimal (`smol-toml` only
  if required by the shim; otherwise prefer zero runtime deps until proven necessary).

## Recommended Plan Decomposition

Mirrors roadmap plans with concrete file deliverables:

1. **01-01 — Vendor upstream core 2.12.x snapshot and catalogue Bun API call sites**
   - Add `UPSTREAM.md`, license/attribution, vendored `core/` copy at commit `3ddf616`.
   - Add deterministic inventory/catalogue script + `core-compat-manifest.json` listing every
     `Bun.*`, `bun:*`, shebang, and `import.meta.main` site with shim mapping.
   - Ensure no hand edits to core prose/semantics; record snapshot hash/commit.

2. **01-02 — Implement Bun→Node compatibility shim and golden differential test harness**
   - Implement `compat/bun-shim.ts` (or `core/compat/`) for all enumerated APIs: spawn/sleep/stdin/
     JSONC/TOML/semver/which/sleep/file/glob/stringWidth/markdown, and portable replacements for
     `bun:ffi` locks/records/usage plus entry guards/shebangs.
   - Patch vendored call sites minimally; keep manifest in sync with patches.
   - Add `node --test` golden/differential harness with committed fixtures + Bun reference
     generator, covering markdown fingerprints, locks, usage/record core, and engine directives.
   - Verify all ported tooling runs under Node with `Bun` undefined (no Bun on PATH / no `bun:`).

3. **01-03 — Scaffold dual-harness extension package with smoke command**
   - Create `package.json` (`pi` member block, `engines.node >= 22.13`), `extensions/index.ts`
     default export factory, harness manifest stubs `harness/pi/manifest.ts`,
     `harness/pig/manifest.ts`, and a minimal `/aidlc --version`/smoke command + tool.
   - Add Node-based factory smoke test (fake Pi host API) and PiG extension load/validation smoke
     (using `pig` isolated Node subprocess if feasible in environment; otherwise document exact
     command + skip/pending integration check).
   - Add `.gitignore` and test scripts (`npm test` / `node --test`) and ensure package membership is
     explicit.

## Validation Architecture

Deterministic test layers for Nyquist validation:

| Layer | Tool/command | What it proves | Failure signal |
|-------|--------------|----------------|----------------|
| Static runtime compatibility | `node --test tests/compat-static.test.ts` (or `.mjs`) scanning `core/` and manifest | No unshimmed `Bun.`/`bun:` runtime imports remain outside allowlisted shim/spec files; shebangs and manifest entries complete | test exits non-zero / residual `bun:` import or unmapped `Bun.` site reported |
| Shim unit tests | `node --test tests/compat/*.test.ts` | Each shim API matches documented semantics (JSONC comments/strings, spawn exit/stdout/stderr, sleep, which, semver, glob, file, TOML) | assertion failures |
| Golden differential tests | `node --test tests/differential/*.test.ts` + `scripts/generate-bun-golden.ts` run with Bun in dev/CI | Node output for markdown fingerprints, locks, usage/records, engine directives is byte-identical to committed Bun reference fixtures | non-zero exit or fixture mismatch diff |
| Node-without-Bun run | `PATH` restricted or guard that throws if `globalThis.Bun` is defined; `node core/tools/aidlc-orchestrate.ts ...` fixture invocation | Engine/tools run on Node with no Bun installed and no accidental Bun dependency | `ReferenceError: Bun is not defined` or non-zero engine exit |
| Dual-harness factory smoke | `node --test tests/extension.test.ts` with fake Pi-compatible host | Default export factory registers command/tool/handlers and smoke command returns version | test fails / no registration |
| PiG extension validation | `pig install ./ --validate-only --json` or `pig -e ./extensions/index.ts ...` in isolated temp config/session if available | Package/extension is discoverable and loads in pig's isolated Node subprocess path | non-zero exit / invalid member / missing registration |

Nyquist notes: every requirement in Phase 1 (`CORE-01`, `CORE-02`, `CORE-03`, `HARN-01`) should
map to at least one automated test above. Differential fixtures must be generated/committed so
normal `node --test` runs are deterministic and do not require Bun on the end-user machine; Bun is
dev/CI only for regenerating reference fixtures.

## Risks / Pitfalls to Carry into Planning

- **Markdown equivalence is the hardest bit.** `Bun.markdown` edge-case behavior (tables, containers,
  raw HTML inline callbacks) is fingerprint-sensitive. Start with fixture corpus derived from
  upstream tests/docs and fail loudly on mismatch; isolate any unavoidable divergence.
- **`bun:ffi` lock replacement** must preserve lock semantics and metadata, not merely "work".
- **Pi is symlinked to pig here**, so do not rely on executable-name harness detection; make the
  factory host-injected/testable and document the real-`pi` validation gap.
- **Gateway/entry guards**: `import.meta.main` in Node under type-stripping needs verification; patch
  cleanly and test invoked scripts.
- **No core prose/semantics edits**: keep vendored snapshot diff limited to shim seams and record in
  compatibility manifest.

## Sources

- `/tmp/aidlc-workflows` at commit `3ddf616` (v2.12.0): `core/`, `harness/codex/manifest.ts`,
  `package.json`, `LICENSE`, `core/tools/aidlc-version.ts`, `core/tools/aidlc-markdown.ts`,
  `core/tools/aidlc-locks.ts`, `core/tools/aidlc-record-core.ts`, `core/tools/aidlc-usage.ts`,
  `core/tools/aidlc-orchestrate.ts`, `core/tools/aidlc-init.ts`.
- Local environment probes (`node --version`, `bun --version`, grep inventory, binary symlinks).
- `.planning/research/STACK.md`, `ARCHITECTURE.md`, `PITFALLS.md`, `SUMMARY.md`.
- PiG docs bundle `/home/bdutta/.pig/docs/bundle-210a9800c35a6b1c/` (`extensions.md`,
  `extension-api.md`, `packages.md`, `trust.md`).
