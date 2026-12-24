# AI-DLC for Pi and PiG (Phase 1)

TypeScript/Node extension scaffold for running AI-DLC 2.12.x on `pi` and `pig`.
The vendored upstream `core/` snapshot lives in `core/` (version 2.12.0, commit
`3ddf616`) with a minimal Bun→Node compatibility shim in `compat/`.

## Development

```bash
node --test            # full Node test suite (no Bun required)
bun scripts/generate-bun-golden.mjs --check   # optional dev/CI golden check
```

Run the extension smoke test directly with the fake-host test or load the
package in `pig` for validation:

```bash
pig package validate . --json
```

## Dual-harness architecture

- `extensions/index.ts` — one shared Pi-compatible default export factory.
- `extensions/adapters/host.ts` — explicit host detection/adapter seam.
- `harness/pi/manifest.ts`, `harness/pig/manifest.ts` — harness data (layout,
  invocation, transport).
- `compat/` — Bun→Node shim and markdown renderer used by vendored `core/`.

Environment caveat: on the current development machine `/home/bdutta/.local/bin/pi`
is a symlink to `pig`, so real-native-`pi` in-process loading cannot be proven
here. Phase 1 verifies the Pi canonical API with an in-process fake host and
verifies PiG through `pig package validate`; native `pi` validation is recorded
as a manual verification item in `01-VALIDATION.md`.
