/**
 * Aegis stage-5 runner: ingest → work orders → proposals → receipts.
 *
 * Emits one EvidenceReceipt per work order (criterion aegis/work-order/…)
 * and one per proposal (criterion aegis/proposal/…), all validated at
 * issuance by the vendored contract validator and all
 * authorizationGranted: false. Deterministic: a fixed RUN_AT timestamp
 * and stable ordering make re-runs on unchanged inputs byte-identical.
 *
 * This engine PROPOSES only. It never applies a patch, never opens a PR,
 * never writes to any target repo.
 */

import { createReceipt, validateReceipt } from "./receipt.mjs";
import { buildWorkOrders } from "./ingest.mjs";
import { buildProposals } from "./propose.mjs";
import { containsSecret } from "./security/future-you-me.mjs";

export const RUN_AT = "2026-12-02T14:30:00Z";
export const APPLICATION = "aegis";

function slug(s) {
  return s.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
}

export function runRemediation({ p2Receipts, sarissaAssessments, sarissaReceipts }) {
  if (containsSecret([p2Receipts, sarissaAssessments, sarissaReceipts])) throw new Error("blocked: secret material in remediation inputs");
  const workOrders = buildWorkOrders({ p2Receipts, sarissaAssessments, sarissaReceipts });
  const proposals = buildProposals(workOrders);
  const woById = new Map(workOrders.map((w) => [w.id, w]));
  const receipts = [];

  for (const wo of workOrders) {
    receipts.push(
      createReceipt({
        application: APPLICATION,
        repository: wo.targetRepository,
        commitSHA: wo.targetCommitSHA,
        criterion: `aegis/work-order/${slug(wo.sourceCriterion)}`,
        observedAt: RUN_AT,
        evidenceSource:
          `aegis work order ${wo.id} from ${wo.source} receipt ${wo.sourceReceiptId ?? "unavailable"} ` +
          `(source status ${wo.sourceStatus}); severity ${wo.severity}; finding: ${wo.finding}`,
        status: "VERIFIED",
      })
    );
  }

  for (const p of proposals) {
    const wo = woById.get(p.workOrderId);
    const status =
      p.class === "BLOCKED" ? "BLOCKED" : p.class === "mechanical-patch" ? "VERIFIED" : "INFERRED";
    receipts.push(
      createReceipt({
        application: APPLICATION,
        repository: wo.targetRepository,
        commitSHA: wo.targetCommitSHA,
        criterion: `aegis/proposal/${slug(p.class)}`,
        observedAt: RUN_AT,
        evidenceSource:
          `aegis proposal ${p.id} for work order ${wo.id} (${wo.source}/${wo.sourceCriterion} on ${wo.targetRepository}): ` +
          `class ${p.class}; ${p.class === "BLOCKED" ? `blocked: ${p.blockedReason} ` : ""}` +
          `guard: ${p.recurrenceGuard}`,
        status,
      })
    );
  }

  for (const r of receipts) {
    const v = validateReceipt(r);
    if (!v.valid) {
      throw new Error(`aegis: emitted receipt failed validation: ${v.errors.join(", ")}`);
    }
  }
  return { workOrders, proposals, receipts };
}
