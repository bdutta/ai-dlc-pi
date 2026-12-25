---
phase: "06"
slug: "06-advanced-parity-fidelity-audit"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-25"
---

# Phase 06 — Security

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
| T-06-01 | Spoofing | Composer confirmation | high | mitigate | Apply requires validateApproval on recorded human turn; reject missing/fabricated; tests assert refusal (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-02 | Tampering | Composer proposal/apply | medium | mitigate | Proposal deterministic/rationale; apply writes only confirmed settings keys; tests check no write before confirm (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-03 | Supply Chain | Auxiliary skill packaging | medium | mitigate | Explicit package members to existing core skill files; PiG validate ensures members legal; tests assert 5 present (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-SC | Supply Chain | Skill content; Plugin runtime; Team/worktree logic reuse; Upstream source provenance | high | mitigate | Ship vendored pinned core skills unchanged; no external skill downloads; No native PiG plugin runtime invented; plugins project into pinned core asset formats/extension resources only; Reuse vendored core holder/team/worktree naming/safety semantics; no remote fetch/network in tests; Pin commit/version/license; re-vendor from provided checked-out source only, no floating latest/network fetch in script (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-04 | Path Traversal | Plugin contribution paths | high | mitigate | Reject absolute/`..` contribution paths and symlink escapes; tests cover path escape (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-05 | Tampering | Strict-additive plugin contributions | high | mitigate | Validate manifest allowed contribution kinds/names, reject duplicates/unknown structures; projection additive with marker; tests assert (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-06 | Repudiation | Plugin projection overwrite | medium | mitigate | Apply refuses overwriting unrelated files without marker/force; tests assert fail-closed (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-07 | Path Traversal | Worktree target paths | high | mitigate | Reject outside-root/`.git`/symlink ancestors before git worktree add; tests cover unsafe targets (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-08 | Injection | Git worktree subprocess | high | mitigate | spawnSync argv arrays only, no shell; validated branch/unit names; timeout; tests use local git repos (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-09 | Tampering | Claims/releases state | medium | mitigate | Deterministic claim record files/ref prefixes and owner conflict handling; tests assert release/duplicate behavior (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-10 | Tampering | Re-vendor patching/upstream snapshot | high | mitigate | Script checks pinned commit/version/license and manifest; dry-run no writes; applies only enumerated patch seams; drift checks fail closed (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-11 | Repudiation | Divergence log completeness | medium | mitigate | Tests assert D-01..D-11 entries include rationale+verification; docs reference actual tests (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |
| T-06-12 | Tampering | E2E fixture state/audit | medium | mitigate | Temp project fixtures only, cleanup, deterministic assertions, no network (verified at ASVS L1 via tests/composer.test.mjs, tests/auxiliary-skills.test.mjs, tests/plugin-projection.test.mjs, tests/team-claims.test.mjs, tests/multi-repo-worktrees.test.mjs, tests/fidelity-e2e.test.mjs, tests/revendor.test.mjs) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on (high) count toward threats_open*

---

## Accepted Risks Log

No accepted risks.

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
