# Upstream Source

- **Repository:** `awslabs/aidlc-workflows`
- **Version:** `2.12.0` (`AIDLC_VERSION` in `core/tools/aidlc-version.ts`)
- **Commit:** `3ddf616bceee11076d34d7617dadbbd5a9741282` (`3ddf616`)
- **License:** MIT No Attribution (MIT-0), see `LICENSE.upstream`
- **Vendored:** 2026-12-24

## Vendoring policy

`core/` is a pinned, read-only snapshot of upstream `core/`. Local changes are limited to the
enumerated runtime-compatibility seams recorded in `core-compat-manifest.json` (Bun API call
sites, `bun:ffi` replacements, entry shebangs, and `import.meta.main` guards). Stage names,
gate semantics, methodology prose, agents, scopes, knowledge layers, sensors, and templates must
not be edited locally. Any harness adaptation belongs in adapter/manifest seams outside `core/`
or must be recorded in `docs/DIVERGENCE-LOG.md`.

Re-vendoring: follow `docs/REVENDOR.md` and `scripts/revendor.mjs`; replace `core/` with the next pinned
upstream snapshot, re-apply the enumerated patch set from `core-compat-manifest.json`, and re-run the
differential tests.
