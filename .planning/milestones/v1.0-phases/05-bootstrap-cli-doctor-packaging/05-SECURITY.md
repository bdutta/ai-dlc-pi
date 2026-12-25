---
phase: "05"
slug: "05-bootstrap-cli-doctor-packaging"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 05 — Security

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
| T-05-01 | Tampering | Managed .gitignore/.gitattributes blocks | high | mitigate | Marker-scoped merge preserves user content outside block, idempotent; tests assert no corruption/duplication (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-02 | Tampering | Bootstrap overwriting project state/settings | high | mitigate | Never overwrite existing state/settings keys; dryRun and tests assert preservation (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-03 | Spoofing | Unsupported CLI contribution | medium | mitigate | Ship real standalone bin/aidlc + /aidlc init fallback; never fake pi/pig CLI contribution; document fallback (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-SC | Supply Chain | Bootstrap script execution; Command surface reuse; Reused core config/model helpers; External package validation subprocess | high | mitigate | Node builtins only, argv-safe paths resolved from explicit project-dir; no shell interpolation; Route flags to vendored engine/conductor and pinned manifests; no new routing semantics in parser; Reuse pinned core settings/model policy/diagnostics semantics; no new credential providers; Spawn pig with argv array, isolated temp config dir, timeout; no shell interpolation (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-04 | Tampering | /aidlc flag parsing/request preservation | medium | mitigate | Deterministic parser preserves request text and rejects unknown/missing flags; tests assert exact routing/errors (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-05 | Denial of Service | Oversized questions/options | medium | mitigate | Enforce measured option/message/label limits and reject/trim deterministically; tests cover over-limit (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-06 | Spoofing | Structured vs numbered question rendering | low | accept | Both renderings preserve choice labels/order without inventing choices; tests assert mutation-free rendering (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-07 | Information Disclosure | Doctor/config diagnostics secrets | high | mitigate | Diagnostics print only trust/config/state/model metadata; never env secret values/credentials; tests assert no secret strings (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-08 | Tampering | Config file writes | medium | mitigate | Preserve existing keys, validate JSON/key domains, scope-local overrides; tests assert round-trip and preservation (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-09 | Repudiation | Trust/state health false positives | medium | mitigate | Explicit checks/fixes for missing runtime, untrusted project, wrong state version; tests assert warn/error + fixes (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-10 | Tampering | Package explicit member declarations | high | mitigate | Inventory checks explicit members exist and no wildcard-only; tests + PiG validate (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-11 | Spoofing | Trust behavior claims | medium | mitigate | Docs/guidance reflect actual PiG trust rules (`~/.pig/agent/trust.json`, untrusted loads nothing, `--approve`); tests assert guidance text (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |
| T-05-12 | Information Disclosure | Status surface text | low | accept | Status text contains only stage/phase/counts, no secrets or paths; bounded widget lines (verified at ASVS L1 via tests/bootstrap.test.mjs, tests/cli.test.mjs, tests/aidlc-command.test.mjs, tests/question-rendering.test.mjs, tests/doctor.test.mjs, tests/config-onboarding.test.mjs, tests/package-validation.test.mjs, tests/status-surface.test.mjs) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-05-01 | T-05-06 | Both renderings preserve choice labels/order without inventing choices; tests assert mutation-free rendering | security audit (ASVS L1) | 2026-12-25 |
| R-05-02 | T-05-12 | Status text contains only stage/phase/counts, no secrets or paths; bounded widget lines | security audit (ASVS L1) | 2026-12-25 |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-25 | 13 | 13 | 0 | inline security audit (gsd-security-auditor role dispatch unavailable) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-25
