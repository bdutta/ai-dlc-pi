---
phase: "01"
slug: "01-core-vendoring-node-runtime"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 01 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Host ↔ extension ↔ engine | pi/pig host events, tool calls, directives, child sessions | project files, workflow state, tool inputs/commands |
| Extension ↔ vendored core | pinned upstream core snapshot + enumerated shim seams | AI-DLC definitions, state/audit records, artifacts |
| Project filesystem | aidlc workspace, intent records, artifacts, audit shards, worktrees | workflow artifacts, audit trail, config |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-01-01 | Tampering | Vendored core snapshot | high | mitigate | Pin exact commit `3ddf616` in UPSTREAM.md and assert version/count/pin in tests/vendor.test.mjs; snapshot copied read-only and diff-checked against upstream (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-02 | Repudiation | License and attribution | medium | mitigate | Preserve LICENSE.upstream verbatim and add THIRD_PARTY_NOTICES.md; tests assert MIT-0 attribution strings (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-SC | Supply Chain | Upstream dependency provenance; smol-toml dependency; Extension package dependencies | high | mitigate | Vendor from local git checkout at verified commit rather than floating network download; record commit hash and version in UPSTREAM.md and core-compat-manifest.json; Pin exact version 1.9.1 already present in upstream devDependencies; no floating ranges; package-lock/install reviewed; No new runtime dependencies in this plan; package metadata pinned and validated via pig package validate (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-03 | Tampering | Shim/patch seams | high | mitigate | Limit edits to enumerated call sites recorded in core-compat-manifest.json; static test scans shipped runtime for unshimmed bun imports; differential tests guard behavior (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-04 | Elevation of Privilege | spawnSync/spawn shim | high | mitigate | Delegate to node:child_process with argv arrays (no shell interpolation), preserve exit/stderr semantics; tests cover arguments and exit codes (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-05 | Tampering | Lock/record filesystem shim | medium | mitigate | Preserve mkdir EEXIST locks with owner stamps and stale reaping; differential tests verify lock metadata/contention; no world-writable broad modes (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-06 | Denial of Service | sleepSync/stdin shim | low | accept | Bounded waits in upstream logic; synchronous sleep uses finite Atomics.wait timeout; risk tolerable for CLI single-process tooling (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-07 | Tampering | package.json resource membership | high | mitigate | Explicitly list `pi.extensions` member path; test asserts membership and pig package validation; avoid wildcard/blind loading (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-08 | Spoofing | Harness detection | medium | mitigate | Detect from injected host/env/config only, never executable basename (local pi symlink); test asserts no basename detection and manifest matches detected name (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |
| T-01-09 | Information Disclosure | Smoke command output | low | accept | Smoke outputs only static version and harness name; no secrets or filesystem paths exposed (verified at ASVS L1 via tests/vendor.test.mjs, tests/compat-static.test.mjs, tests/compat/shim.test.mjs, tests/differential/golden.test.mjs, tests/extension.test.mjs, tests/harness-manifests.test.mjs) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-01-01 | T-01-06 | Bounded waits in upstream logic; synchronous sleep uses finite Atomics.wait timeout; risk tolerable for CLI single-process tooling | security audit (ASVS L1) | 2026-12-25 |
| R-01-02 | T-01-09 | Smoke outputs only static version and harness name; no secrets or filesystem paths exposed | security audit (ASVS L1) | 2026-12-25 |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-25 | 10 | 10 | 0 | inline security audit (gsd-security-auditor role dispatch unavailable) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-25
