# Packaging, Validation & Trust

## Install

```bash
pig install ./ai-dlc-pi          # validated package install
pi install ./ai-dlc-pi           # Pi package flow
node bin/aidlc init --harness pig  # standalone bootstrap fallback
```

The package explicitly lists its members in `package.json` (`pi.extensions`, `pi.skills`, `bin.aidlc`);
a `pi` block loads only declared members.

## Validate

```bash
pig package validate . --json
pig install --validate-only --json .
node bin/aidlc version
```

If a harness contributed top-level `aidlc` CLI command is unavailable, use the standalone `bin/aidlc`
and in-session `/aidlc init` fallback (never a fake harness subcommand). On this development machine
`pi` is symlinked to `pig`; native `pi` validation is recorded as manual.

## Trust behavior

- PiG stores project trust decisions in `~/.pig/agent/trust.json` keyed by canonical project path
  (ancestor inheritance).
- Until a project is trusted, PiG uses global configuration alone and loads no project-local
  extensions/skills (`.pig/extensions`, `.pig/skills`, `.agents/skills`).
- Print/JSON/RPC modes cannot show a trust prompt; pass `--approve` or save trust via `/trust` first.
- Pi follows Pi's project-trust rules and `~/.pi/agent/trust.json`; project resources are not loaded
  untrusted.
