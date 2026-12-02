/**
 * Aegis stage-5 ingestion: turn upstream engine output into work orders.
 *
 * Inputs (machine-readable, produced by stages 2 and 3):
 *  1. Protect Me 2 receipts (p2-receipts.json) — one EvidenceReceipt per
 *     criterion per target. A receipt is a NON-PASS finding when its
 *     criterion rule below fires; passing receipts yield no work order.
 *  2. Sarissa assessments (sarissa-assessments.json) + receipts
 *     (sarissa-receipts.json) — per repo, per dimension. Sarissa's design
 *     law is "presence is never proof": only a verified dimension scores
 *     10. Every APPLICABLE dimension scoring above 10 is therefore a
 *     failing dimension and yields exactly one work order.
 *
 * Every work order links back to its source receipt by evidenceHash.
 * No secret VALUES are read or emitted — file/key NAMES only.
 */

export const DIMENSION_ORDER = Object.freeze([
  "evidenceShape",
  "authTenancy",
  "tests",
  "ci",
  "deploymentBinding",
  "recovery",
  "billingExposure",
]);

function sarissaSeverity(score) {
  if (score >= 90) return "CRITICAL";
  if (score >= 70) return "HIGH";
  if (score >= 40) return "MEDIUM";
  return "LOW";
}

/** Parse the counts out of a P2 dependency-risky-patterns evidenceSource. */
function parseRiskyCounts(evidenceSource) {
  const grab = (re) => {
    const m = evidenceSource.match(re);
    return m ? Number(m[1]) : 0;
  };
  return {
    wildcard: grab(/(\d+) wildcard\/latest dependency range/),
    lifecycle: grab(/(\d+) lifecycle script/),
    evalUses: grab(/(\d+) non-test source file\(s\) using eval\(\)/),
  };
}

/**
 * P2 criterion rules: return a finding descriptor or null (pass).
 * Rules are explicit per criterion and total over the five P2 criteria.
 */
export function p2Finding(receipt) {
  const src = receipt.evidenceSource;
  switch (receipt.criterion) {
    case "tracked-env-files": {
      const m = src.match(/found: (.+)$/);
      if (!m) return null;
      const files = m[1].split(", ").map((s) => s.trim()).filter(Boolean);
      if (files.length === 0) return null;
      const real = files.filter((f) => !/\.(example|sample|template|defaults)$/.test(f));
      // A template-style name (.env.local.example) is a LOW naming finding;
      // a real env file (.env.production) is HIGH.
      const severity = real.length > 0 ? "HIGH" : "LOW";
      return {
        criterion: "tracked-env-files",
        severity,
        finding: `tracked env file(s) in git: ${files.join(", ")}`,
        detail: { files },
      };
    }
    case "security-headers-posture": {
      // Config-level only: an INFERRED posture was never probed live, so it
      // is non-pass by the stage-2 status discipline itself.
      if (receipt.status === "INFERRED") {
        return {
          criterion: "security-headers-posture",
          severity: "LOW",
          finding:
            "security-header posture is INFERRED from configuration only; live response headers were NOT probed",
          detail: {},
        };
      }
      return null;
    }
    case "dependency-lockfile-presence": {
      return /lockfile\(s\) tracked:/.test(src)
        ? null
        : {
            criterion: "dependency-lockfile-presence",
            severity: "MEDIUM",
            finding: "no tracked dependency lockfile observed",
            detail: {},
          };
    }
    case "dependency-risky-patterns": {
      const counts = parseRiskyCounts(src);
      if (counts.wildcard === 0 && counts.lifecycle === 0 && counts.evalUses === 0) return null;
      const parts = [];
      if (counts.evalUses > 0) parts.push(`${counts.evalUses} non-test source file(s) using eval()`);
      if (counts.wildcard > 0) parts.push(`${counts.wildcard} wildcard/latest dependency range(s)`);
      if (counts.lifecycle > 0) parts.push(`${counts.lifecycle} npm lifecycle script(s)`);
      return {
        criterion: "dependency-risky-patterns",
        severity: counts.evalUses > 0 ? "MEDIUM" : "LOW",
        finding: `risky dependency/source pattern(s): ${parts.join("; ")}`,
        detail: counts,
      };
    }
    case "route-registry-alignment": {
      if (!/UNREGISTERED/.test(src)) return null;
      const hosts = [...src.matchAll(/UNREGISTERED: ([a-z0-9.-]+)/gi)].map((m) => m[1]);
      return {
        criterion: "route-registry-alignment",
        severity: "MEDIUM",
        finding: `declared host(s) UNREGISTERED in Domain Registry data: ${hosts.join(", ")}`,
        detail: { hosts },
      };
    }
    default:
      return null;
  }
}

/**
 * Build the full work-order list. Deterministic: P2 receipts in file
 * order, then Sarissa assessments in rank order with dimensions in
 * DIMENSION_ORDER. IDs are sequential (WO-0001…) in that order.
 */
export function buildWorkOrders({ p2Receipts, sarissaAssessments, sarissaReceipts }) {
  const orders = [];
  let n = 0;
  const nextId = () => `WO-${String(++n).padStart(4, "0")}`;

  for (const receipt of p2Receipts) {
    const f = p2Finding(receipt);
    if (!f) continue;
    orders.push({
      id: nextId(),
      source: "protect-me-2",
      sourceCriterion: receipt.criterion,
      sourceReceiptId: receipt.evidenceHash,
      sourceEvidenceHash: receipt.evidenceHash,
      sourceStatus: receipt.status,
      targetRepository: receipt.repository,
      targetCommitSHA: receipt.commitSHA,
      application: receipt.application,
      criterion: f.criterion,
      severity: f.severity,
      finding: f.finding,
      detail: f.detail,
    });
  }

  const sarissaReceiptByKey = new Map();
  for (const r of sarissaReceipts) {
    sarissaReceiptByKey.set(`${r.repository}|${r.criterion}`, r);
  }

  const ranked = [...sarissaAssessments].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  for (const a of ranked) {
    for (const dim of DIMENSION_ORDER) {
      const d = a.dimensions[dim];
      if (!d || !d.applicable || d.score === null || d.score <= 10) continue;
      const srcReceipt = sarissaReceiptByKey.get(`${a.repository}|${d.criterion}`);
      orders.push({
        id: nextId(),
        source: "sarissa",
        sourceCriterion: d.criterion,
        sourceReceiptId: srcReceipt ? srcReceipt.evidenceHash : null,
        sourceEvidenceHash: srcReceipt ? srcReceipt.evidenceHash : null,
        sourceStatus: srcReceipt ? srcReceipt.status : "UNKNOWN",
        targetRepository: a.repository,
        targetCommitSHA: a.headSHA,
        application: a.application,
        criterion: dim,
        severity: sarissaSeverity(d.score),
        finding: `Sarissa dimension ${dim} scored ${d.score}/100 (band ${a.band}, overall ${a.overallRisk}): ${d.basis}`,
        detail: { dimension: dim, score: d.score, band: a.band, overallRisk: a.overallRisk },
      });
    }
  }
  return orders;
}
