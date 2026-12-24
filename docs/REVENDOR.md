# Upstream Re-vendor Procedure

1. Obtain the target `awslabs/aidlc-workflows` tag/commit in a local checkout (no floating `@latest`).
2. Verify `core/tools/aidlc-version.ts` (`AIDLC_VERSION`), root `LICENSE` (MIT-0), and recorded commit.
3. Run `node scripts/revendor.mjs --check` to confirm current snapshot metadata/docs and manifest consistency.
4. Preview with `node scripts/revendor.mjs --dry-run --source <upstream-core-dir> --commit <sha> --version <ver>`.
5. Replace `core/` from the pinned source, preserving `core/tools/data/stage-graph.json` + `scope-grid.json` (regenerate via graph compile), then re-apply enumerated compatibility seams (`scripts/apply-compat-patches.mjs` / `scripts/catalogue-bun-api.mjs --write`).
6. Regenerate Bun golden fixtures (`bun scripts/generate-bun-golden.mjs`), run `bun scripts/generate-bun-golden.mjs --check`, `node scripts/catalogue-bun-api.mjs --check`, `node core/tools/aidlc-graph.ts compile --check`, and full `node --test` suite.
7. Update `UPSTREAM.md`, `core-compat-manifest.json`, `docs/DIVERGENCE-LOG.md`; review diff to ensure no stage/gate prose/semantic edits outside the enumerated seams.
