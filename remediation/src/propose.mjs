/**
 * Aegis stage-5 proposals: for every work order, the smallest reversible
 * remediation PLAN. Proposals are PROPOSALS ONLY — this engine never
 * applies a patch, never opens a PR, never touches a live branch.
 *
 * Classes:
 *  - "mechanical-patch": the fix is mechanical, the target is one of
 *    Ray's repos, and the actual patch is generated as a file under
 *    remediation/patches/ for a human lane to carry.
 *  - "plan-only": a concrete step plan for the named owning lane; not
 *    safely reducible to a mechanical patch.
 *  - "BLOCKED": the proposal cannot be made safe yet; blockedReason
 *    names the exact prerequisite. BLOCKED is a label, not a failure.
 *
 * Every proposal names its recurrence guard (never-fail-twice law) and
 * its rollback.
 */

const UNREACHABLE_REPO = "jussray/ULTRATHINK-COUNCIL";

const BIP_SEQUENCED_REASON =
  "SEQUENCED: .env.production was committed deliberately for Cloudflare Pages " +
  "(commit e5f43b32, 2026-07-13) and the Pages build may read it today. The " +
  "deletion/untrack is BLOCKED until a founder/ops action relocates the 3 " +
  "client-safe values (names only: EXPO_PUBLIC_SUPABASE_URL, " +
  "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_BACKEND_URL) into the " +
  "Sekret-Bip Cloudflare Pages project environment settings AND a Pages " +
  "build is verified passing on those settings. Deleting first can break " +
  "the production build. (A prepare-only sibling PR, Sekret-Bip #1302, is " +
  "already staged by the env-untrack lane; the deletion half stays held.)";

const UNREACHABLE_REASON =
  "Target repo unreachable in the Sarissa spot-check: git ls-remote returned " +
  "no HEAD and the clone was refused (repo private or renamed since the " +
  "audit read it). No proposal can be made safe against an unverified " +
  "target; founder must confirm the repo still exists under this name and " +
  "restore read access before any remediation is planned.";

function p2Proposal(wo) {
  const repo = wo.targetRepository;
  switch (wo.criterion) {
    case "tracked-env-files": {
      if (repo === "jussray/Sekret-Bip") {
        // Two proposals: the sequenced deletion (BLOCKED) and the
        // prepare-only half (mechanical patch).
        return [
          {
            class: "BLOCKED",
            blockedReason: BIP_SEQUENCED_REASON,
            summary:
              "Untrack .env.production (git rm --cached) — held until the Pages-settings relocation sequence completes.",
            steps: [
              "FOUNDER/OPS: relocate the 3 client-safe EXPO_PUBLIC_ values (names only in this plan; values never pass through Aegis) into the Sekret-Bip Cloudflare Pages project environment settings.",
              "Verify a Pages build passes consuming the settings, proving the build no longer needs the tracked file.",
              "Only then: one-file follow-up change `git rm --cached .env.production` on main via the normal PR gate; the .gitignore floor from the prepare patch makes the untrack stick.",
              "Re-run Protect Me 2 tracked-env-files against the new head; expect 0 real env files.",
            ],
            dependencies: ["founder-action:cloudflare-pages-settings-relocation"],
            recurrenceGuard:
              "The .gitignore floor (.env.* with example negations) from the prepare patch, plus a scheduled Protect Me 2 tracked-env-files re-scan witness — a newly tracked env file surfaces as a fresh work order the day it lands.",
            rollback:
              "No change is made while BLOCKED, so there is nothing to roll back. After the eventual untrack, rollback is re-adding the file from git history (values are client-public by design).",
            owningLane: "env-untrack lane (founder-gated sequence)",
          },
          {
            class: "mechanical-patch",
            summary:
              "Prepare-only: add the .gitignore env floor and a names-only .env.production.example template. .env.production itself is NOT touched.",
            steps: [
              "Apply patches/sekret-bip-env-floor.patch on a fresh branch off Sekret-Bip main (human lane; Aegis never applies it).",
              "Confirm `git check-ignore .env.production` behavior is unchanged for the still-tracked file (ignore rules do not untrack), and that a hypothetical new .env.<name> file WOULD be ignored.",
              "Land through the normal PR gate; merge is a founder call.",
            ],
            patchFile: "patches/sekret-bip-env-floor.patch",
            dependencies: [],
            recurrenceGuard:
              ".gitignore floor `.env.*` + `!.env.example` + `!.env.*.example` makes the whole env-file class ignored by default; Protect Me 2's tracked-env-files criterion re-scans on schedule as the witness.",
            rollback:
              "Revert the patch: removes the 3 added .gitignore lines and the new template file. .env.production was never modified, so rollback is side-effect free.",
            owningLane: "env-untrack lane",
          },
        ];
      }
      // FCR .env.local.example — template-style naming finding.
      return [
        {
          class: "plan-only",
          summary:
            "Resolve the template-name mismatch: the tracked .env.local.example is a template-style file whose name is not on the scanner's exact allowlist.",
          steps: [
            "FCR lane picks ONE: rename the file to an allowlisted template name (.env.example), or keep the name and record it as an accepted template in the Protect Me 2 allowlist with a comment naming why.",
            "Re-run Protect Me 2 tracked-env-files against FCR; expect 0 findings or an explicitly allowlisted template.",
          ],
          dependencies: [],
          recurrenceGuard:
            "Protect Me 2's env rule + allowlist is the standing witness: any new tracked env file, template-named or not, is re-reported on the next scan instead of silently passing.",
          rollback: "Rename/allowlist change reverts in one commit; no content of the template file changes.",
          owningLane: "founder-control-room lane",
        },
      ];
    }
    case "security-headers-posture":
      return [
        {
          class: "plan-only",
          summary:
            "Upgrade header posture from INFERRED to VERIFIED: probe the live site's response headers, then close any gap in configuration.",
          steps: [
            "Owning lane runs a live-header probe against the target's registered live host(s) and records per-header presence (names only).",
            "Diff live headers against the config-declared set; any missing standard header is added to the existing header config (public/_headers / platform config) — config change only.",
            "Re-probe and emit a VERIFIED Protect Me 2 security-headers-posture receipt.",
          ],
          dependencies: [],
          recurrenceGuard:
            "A scheduled live-header probe witness (the stage-2 depth item) re-checks the live posture; drift between config and live headers re-opens this work order class automatically.",
          rollback: "Header config changes revert in one commit; the probe itself is read-only.",
          owningLane: repo === "jussray/Sekret-Bip" ? "Sekret-Bip lane" : "founder-control-room lane",
        },
      ];
    case "dependency-risky-patterns":
      return [
        {
          class: "plan-only",
          summary:
            "Remove the single non-test eval( use in founder-control-room source. NOT mechanical: the replacement depends on what the call site actually evaluates, which only the owning lane can judge.",
          steps: [
            "FCR lane locates the one non-test source file using eval( (bounded scan: first 400 source files) and reads the call site in context.",
            "Replace dynamic evaluation with a structured alternative (explicit parser, lookup table, or sandboxed interpreter) chosen by the owning lane; no behavior change beyond removing dynamic code execution.",
            "Add the recurrence guard (below) in the same change and re-run Protect Me 2 dependency-risky-patterns; expect 0 eval( in non-test source.",
          ],
          dependencies: [],
          recurrenceGuard:
            "A lint/CI rule banning eval( in non-test source (e.g. no-eval) plus the Protect Me 2 risky-patterns re-scan: a reintroduced eval( fails CI and re-opens this finding the same day.",
          rollback: "Single-purpose commit; revert restores the prior call site exactly.",
          owningLane: "founder-control-room lane",
        },
      ];
    case "route-registry-alignment":
      return [
        {
          class: "plan-only",
          summary:
            "Reconcile foundercontrolroom.org with the Domain Registry: either the host record is missing from registry data (data gap) or the declared host is wrong.",
          steps: [
            "Domain Registry lane confirms which side is wrong: check the live routing for foundercontrolroom.org against registry v0.1.1 data.",
            "If the host is real: add its binding/route record to the registry data through the registry lane's normal change path. If the declaration is stale: correct the declaring file in FCR instead.",
            "Re-run Protect Me 2 route-registry-alignment; expect the host REGISTERED with no conflicts.",
          ],
          dependencies: [],
          recurrenceGuard:
            "Protect Me 2's route-registry-alignment criterion runs against the current registry data on schedule: a newly declared-but-unregistered host surfaces immediately as a fresh work order.",
          rollback: "Registry data record removal (or declaration revert) in one commit on the side that changed.",
          owningLane: "domain-registry lane",
        },
      ];
    case "dependency-lockfile-presence":
      return [
        {
          class: "plan-only",
          summary: "Generate and track a dependency lockfile for the target.",
          steps: [
            "Owning lane generates the lockfile with the repo's package manager and commits it unchanged.",
            "Re-run Protect Me 2 dependency-lockfile-presence; expect VERIFIED.",
          ],
          dependencies: [],
          recurrenceGuard: "CI check that the lockfile is present and in sync with the manifest.",
          rollback: "Remove the added lockfile commit.",
          owningLane: "target repo lane",
        },
      ];
    default:
      return [
        {
          class: "plan-only",
          summary: `Manual remediation plan required for P2 criterion ${wo.criterion}.`,
          steps: ["Owning lane scopes the fix from the finding text and lands the smallest reversible change."],
          dependencies: [],
          recurrenceGuard: "Protect Me 2 re-scan of the same criterion on the new head.",
          rollback: "Revert the remediation commit.",
          owningLane: "target repo lane",
        },
      ];
  }
}

const SARISSA_PLANS = {
  evidenceShape: {
    summary:
      "Adopt the shared EvidenceReceipt contract in the target repo: vendor the validator (staged FCR packages/evidence-contract pattern) and emit one receipt per criterion from the repo's own checks.",
    steps: [
      "Target-repo lane vendors the evidence-contract validator (fresh implementation of the specced shape, provenance noted) — no dependency on an unmerged PR.",
      "Wire the repo's existing checks to emit receipts (authorizationGranted: false) and validate every receipt at issuance.",
      "Sarissa re-assessment: evidenceShape drops only when contract-shaped receipts are actually emitted and validated.",
    ],
    recurrenceGuard:
      "A conformance test in the target repo fails if any emitted receipt fails validation or if the non-authorizing invariant weakens; Sarissa's evidenceShape rule re-scores on the next assessment.",
    rollback: "Remove the added vendored package/check wiring (new files only); no existing behavior is modified.",
    owningLane: "target repo lane + evidence-contract lane",
  },
  authTenancy: {
    summary:
      "Verify — do not assume — the auth/tenancy surface: drill the data/api surface and demonstrate tenant isolation. Plan-only: isolation is a property to prove, never a patch to apply blind.",
    steps: [
      "Drill pass over the target's backend/api/auth subtrees (the audit's subdir blind spot) inventorying auth and authorization enforcement points (names/paths only).",
      "Run a tenant-isolation verification: cross-tenant read/write attempts against the data layer must be denied; record results as receipts.",
      "Any isolation gap found becomes its own scoped fix lane with the smallest reversible patch; Sarissa re-scores authTenancy only on verified evidence.",
    ],
    recurrenceGuard:
      "Tenant-isolation tests in CI plus a periodic Sarissa authTenancy re-score; an unverified surface returns to the worst-case branch instead of keeping a stale pass.",
    rollback: "Verification work is read-only/drill-only; any follow-on fix lands as its own revertable commit.",
    owningLane: "target repo lane (Sarissa drill as witness)",
  },
  tests: {
    summary:
      "Bind the test dimension to machine evidence: presence alone floors at 45 (or 90 when absent); only observed pass records lower it.",
    steps: [
      "If no test surface exists: stand up the minimal test harness for the repo's stack and one smoke suite over its critical path.",
      "Emit a machine test-result record (command, exact head SHA, pass/fail counts) from CI on every run, in the evidence-contract hardening pattern.",
      "Sarissa re-scores tests from the result record, not from file presence.",
    ],
    recurrenceGuard:
      "CI publishes the test-result record per exact head; a missing or stale record keeps the dimension floored — silence can never read as a pass.",
    rollback: "Remove the added harness/record wiring (new files); existing code untouched.",
    owningLane: "target repo lane",
  },
  ci: {
    summary:
      "Bind CI posture to check-run records: workflows exist (presence floor 40) but their posture on the exact head was never observed.",
    steps: [
      "Read the target's check runs for the exact assessed head (all pages) and record conclusion per required workflow.",
      "Fix any standing red the read surfaces (fix-first discipline), or record it as a named known-red with an owner.",
      "Emit a CI posture receipt bound to the exact head SHA; Sarissa re-scores from the record.",
    ],
    recurrenceGuard:
      "Per-head CI posture receipts: a new head without a fresh posture record returns the dimension to the presence floor automatically.",
    rollback: "Read/record work only; any red-fix lands as its own revertable commit.",
    owningLane: "target repo lane",
  },
  deploymentBinding: {
    summary:
      "Bind production deployment to the exact commit: produce a deployment receipt naming the deployed SHA and verify it against the live surface.",
    steps: [
      "Capture the deployment record for the current production release (provider readback: deployed SHA / version identity).",
      "Compare against the repo head; any mismatch is named, not smoothed over.",
      "Wire the release path to emit a deployment receipt bound to the exact commit on every deploy (evidence-contract hardening pattern), with a live probe where the surface supports one.",
    ],
    recurrenceGuard:
      "Release gate rejects a deploy with no exact-commit deployment receipt; Sarissa re-scores deploymentBinding from receipts, so an unbound deploy re-opens this work order.",
    rollback: "Receipt wiring is additive; removing it returns the gate to its prior (unbound) state — the gap stays visible in Sarissa either way.",
    owningLane: "target repo lane + release-gate lane",
  },
  recovery: {
    summary:
      "Demonstrate recovery: run a restore/rollback drill on a disposable copy and record the outcome. Undemonstrated recovery scores 90 portfolio-wide until a drill exists.",
    steps: [
      "Snapshot the target's restorable state (repo + named config/data surfaces) into a disposable location.",
      "Run the restore/rollback drill against the copy only — never against production — and time it.",
      "Emit a drill receipt (snapshot identity, restore result, duration); Sarissa re-scores recovery only on a demonstrated drill.",
    ],
    recurrenceGuard:
      "A scheduled drill witness re-runs recovery on a cadence; a failed or skipped drill re-opens this work order instead of letting an old pass age silently.",
    rollback: "The drill runs on a disposable copy; discarding the copy is the rollback. Production is never touched.",
    owningLane: "target repo lane + recovery-drill lane",
  },
  billingExposure: {
    summary:
      "Close the money-path exposure: a billing component is live while evidence shape and deployment binding are unverified. Sequenced after this repo's evidenceShape and deploymentBinding work orders.",
    steps: [
      "Land this repo's evidenceShape and deploymentBinding remediations first (dependencies below) so the money path runs on receipts and exact-commit deploys.",
      "Re-run the payment safety gate / release check for the billing surface and record its receipt.",
      "Sarissa re-scores billingExposure once the underlying dimensions verify.",
    ],
    recurrenceGuard:
      "The payment safety gate stays fail-closed: billing changes without current evidence + deployment receipts block the release check and re-open this work order.",
    rollback: "Gate/receipt wiring is additive and revertable; no billing behavior changes in this proposal.",
    owningLane: "JussPay lane",
  },
};

export function buildProposals(workOrders) {
  const proposals = [];
  let n = 0;
  const nextId = () => `PROP-${String(++n).padStart(4, "0")}`;

  for (const wo of workOrders) {
    let drafts;
    if (wo.source === "protect-me-2") {
      drafts = p2Proposal(wo);
    } else if (wo.targetRepository === UNREACHABLE_REPO) {
      drafts = [
        {
          class: "BLOCKED",
          blockedReason: UNREACHABLE_REASON,
          summary: `Remediation for Sarissa dimension ${wo.criterion} cannot be planned until the target repo is reachable and verified.`,
          steps: [
            "FOUNDER: confirm jussray/ULTRATHINK-COUNCIL still exists under this name (or name its successor).",
            "Restore read access so a fresh spot-check (ls-remote + clone) can run.",
            "Re-run Sarissa assessment for the repo, then re-run Aegis: this work order regenerates with a plannable proposal.",
          ],
          dependencies: ["founder-action:confirm-repo-identity-and-access"],
          recurrenceGuard:
            "Sarissa spot-checks are re-gathered per run and carried as data: an unreachable target stays labeled INFERRED/BLOCKED in the open instead of being smoothed into a plan.",
          rollback: "No change is proposed while BLOCKED; nothing to roll back.",
          owningLane: "founder (repo access) → sarissa lane",
        },
      ];
    } else {
      const plan = SARISSA_PLANS[wo.criterion];
      const dependencies =
        wo.criterion === "billingExposure"
          ? workOrders
              .filter(
                (o) =>
                  o.targetRepository === wo.targetRepository &&
                  (o.criterion === "evidenceShape" || o.criterion === "deploymentBinding")
              )
              .map((o) => o.id)
          : [];
      drafts = [{ class: "plan-only", ...plan, dependencies }];
    }
    for (const d of drafts) {
      proposals.push({ id: nextId(), workOrderId: wo.id, ...d });
    }
  }
  return proposals;
}
