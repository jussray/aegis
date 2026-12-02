# Aegis — Remediation Engine (Cybersecurity Lifecycle Stage 5)

Zero-dependency Node (>= 20), no build step, matching the stage 2–4
engine conventions (Protect Me 2 `review/`, Sarissa `engine/`, Medusa
`src/`). Aegis consumes the machine-readable output of the earlier
stages and turns every finding into a tracked work order plus the
smallest reversible remediation proposal — with an EvidenceReceipt for
each. **Aegis proposes only: it never applies a patch, never opens a
PR, never writes to a target repo.**

## Inputs

1. **Protect Me 2 receipts** (`p2-receipts.json`) — one receipt per
   criterion per target. Explicit per-criterion rules in
   `src/ingest.mjs` decide non-pass: a tracked real env file, a
   template-name mismatch, an INFERRED (never live-probed) header
   posture, any risky pattern count > 0, an UNREGISTERED declared host,
   or a missing lockfile. Passing receipts yield no work order.
2. **Sarissa assessments + receipts** (`sarissa-assessments.json`,
   `sarissa-receipts.json`) — Sarissa's law is *presence is never
   proof*: only a verified dimension scores 10, so every applicable
   dimension scoring above 10 is a failing dimension and yields exactly
   one work order.

Every work order carries its source receipt's `evidenceHash` as the
link back to the finding, the target repo + exact commit SHA, the
criterion/dimension, and a severity (P2: by rule; Sarissa: from the
dimension score — ≥90 CRITICAL, ≥70 HIGH, ≥40 MEDIUM, else LOW).

## Proposals

One or more per work order, each with steps, a **recurrence guard**
(never-fail-twice law), a **rollback**, and a named owning lane:

- `mechanical-patch` — mechanical fix on one of Ray's repos; the actual
  patch is generated under `patches/` for a human lane to carry.
- `plan-only` — a concrete step plan; not safely reducible to a patch
  (e.g. the FCR `eval(` removal, which depends on the call site and is
  owned by the FCR lane).
- `BLOCKED` — cannot be made safe yet; `blockedReason` names the exact
  prerequisite. Two standing cases:
  - **Sekret-Bip `.env.production` untrack — BLOCKED-sequenced.** The
    file was committed deliberately for Cloudflare Pages; its 3
    client-safe values must be relocated into Pages settings and a
    build verified first (founder action). The prepare-only half
    (`.gitignore` floor `.env.*` + names-only `.env.production.example`)
    is a separate `mechanical-patch` proposal.
  - **ULTRATHINK-COUNCIL (all dimensions) — BLOCKED-unreachable.** The
    Sarissa spot-check could not reach the repo (private or renamed);
    no proposal is safe against an unverified target.

## Receipts

One per work order (`aegis/work-order/…`) and one per proposal
(`aegis/proposal/…`), in the shared `evidence-receipt/v1` shape. The
validator in `src/receipt.mjs` is **vendored**: a fresh implementation
of the contract specced in FCR `packages/evidence-contract` (staged
commit `331388d605dc0b28da6056e7c599f61fc710927b`), not a dependency on
the unmerged FCR PR #1245. `authorizationGranted: false` on every
receipt — issuance refuses any other value, so a granting receipt is
unrepresentable. Proposal receipt statuses: mechanical-patch →
VERIFIED (patch generated and present), plan-only → INFERRED (plan
derived, not executed), BLOCKED → BLOCKED.

**Value discipline:** no secret VALUES are read, printed, or stored —
file and key NAMES only. The patch template carries the three
`EXPO_PUBLIC_` names with empty values.

## Run

```sh
node src/cli.mjs \
  --p2 <p2-receipts.json> \
  --assessments <sarissa-assessments.json> \
  --sarissa-receipts <sarissa-receipts.json> \
  --out output
npm test   # node --test test/*.test.mjs
```

Deterministic: a fixed run timestamp (`RUN_AT` in `src/remediate.mjs`)
and stable ordering make re-runs on unchanged inputs byte-identical —
verified in the test suite and by file diff.

## Guard

`test/remediation.test.mjs` is the recurrence guard: it fails if
ingestion drops or duplicates a finding (46 work orders pinned against
an independently recomputed expectation), if the Sekret-Bip case is
labeled anything but BLOCKED-sequenced, if any proposal lacks a guard
or rollback, if any receipt is invalid or authorizing, if a tampered
hash passes, or if a re-run differs by one byte.
