/**
 * EvidenceReceipt core — VENDORED for the Aegis remediation engine.
 *
 * Provenance: fresh implementation of the shared contract shape specced in
 * FCR `packages/evidence-contract` (staged commit
 * 331388d605dc0b28da6056e7c599f61fc710927b, FCR PR #1245 — NOT depended on;
 * this file stands alone so Aegis receipts stay cross-checkable against the
 * contract). Canonical hash: sha256("evidence-receipt/v1:" +
 * JSON.stringify(content fields in lexicographic order, evidenceHash
 * excluded, supersededBy only when present)).
 *
 * Non-authorizing by construction: authorizationGranted is always false;
 * issuance refuses any other value and validation rejects it. A granting
 * receipt is unrepresentable.
 *
 * Zero dependencies (Node >= 20, node:crypto only).
 */

import { createHash } from "node:crypto";

export const EVIDENCE_STATUSES = Object.freeze([
  "VERIFIED",
  "INFERRED",
  "UNKNOWN",
  "BLOCKED",
  "SUPERSEDED",
]);

export const RECEIPT_FIELDS = Object.freeze([
  "application",
  "authorizationGranted",
  "commitSHA",
  "criterion",
  "evidenceHash",
  "evidenceSource",
  "observedAt",
  "repository",
  "status",
  "supersededBy",
]);

export const HASHED_FIELDS = Object.freeze([
  "application",
  "authorizationGranted",
  "commitSHA",
  "criterion",
  "evidenceSource",
  "observedAt",
  "repository",
  "status",
  "supersededBy",
]);

export const CANONICAL_HASH_SPEC =
  "evidence-receipt/v1 — sha256, lowercase hex, of the UTF-8 string " +
  '"evidence-receipt/v1:" + JSON.stringify(orderedContent), where ' +
  "orderedContent contains exactly the receipt's content fields (every " +
  "field except evidenceHash; supersededBy only when present) with keys " +
  "inserted in lexicographic order and no whitespace.";

const SHA_RE = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const HASH_RE = /^[0-9a-f]{64}$/;

export function canonicalHashInput(content) {
  const ordered = {};
  for (const field of HASHED_FIELDS) {
    if (content[field] !== undefined) ordered[field] = content[field];
  }
  return "evidence-receipt/v1:" + JSON.stringify(ordered);
}

export function computeEvidenceHash(content) {
  return createHash("sha256").update(canonicalHashInput(content), "utf8").digest("hex");
}

export function createReceipt(fields) {
  if (fields === null || typeof fields !== "object" || Array.isArray(fields)) {
    throw new TypeError("createReceipt: fields object is required");
  }
  if (fields.authorizationGranted !== undefined && fields.authorizationGranted !== false) {
    const err = new Error(
      "createReceipt: receipts are non-authorizing; authorizationGranted must be false"
    );
    err.code = "NON_AUTHORIZING_VIOLATION";
    throw err;
  }
  const content = {
    application: fields.application,
    repository: fields.repository,
    commitSHA: fields.commitSHA,
    criterion: fields.criterion,
    observedAt: fields.observedAt,
    evidenceSource: fields.evidenceSource,
    status: fields.status,
    authorizationGranted: false,
  };
  if (fields.supersededBy !== undefined) content.supersededBy = fields.supersededBy;
  const receipt = { ...content, evidenceHash: computeEvidenceHash(content) };
  const result = validateReceipt(receipt);
  if (!result.valid) {
    const err = new Error(
      "createReceipt: issued receipt failed validation: " + result.errors.join(", ")
    );
    err.code = "INVALID_RECEIPT";
    err.errors = result.errors;
    throw err;
  }
  return receipt;
}

export function validateReceipt(receipt) {
  const errors = [];
  if (receipt === null || typeof receipt !== "object" || Array.isArray(receipt)) {
    return { valid: false, errors: ["NOT_AN_OBJECT"] };
  }
  for (const key of Object.keys(receipt)) {
    if (!RECEIPT_FIELDS.includes(key)) errors.push("UNKNOWN_FIELD:" + key);
  }
  const nonEmptyString = (field) => {
    if (typeof receipt[field] !== "string" || receipt[field].trim() === "") {
      errors.push("MISSING_OR_EMPTY:" + field);
    }
  };
  nonEmptyString("application");
  nonEmptyString("repository");
  nonEmptyString("criterion");
  nonEmptyString("evidenceSource");

  if (typeof receipt.commitSHA !== "string" || !SHA_RE.test(receipt.commitSHA)) {
    errors.push("INVALID_COMMIT_SHA");
  }
  if (typeof receipt.observedAt !== "string" || Number.isNaN(Date.parse(receipt.observedAt))) {
    errors.push("INVALID_OBSERVED_AT");
  }
  if (!EVIDENCE_STATUSES.includes(receipt.status)) {
    errors.push("INVALID_STATUS");
  }
  if (receipt.authorizationGranted !== false) {
    errors.push("NON_AUTHORIZING_VIOLATION");
  }
  if (receipt.status === "SUPERSEDED") {
    if (typeof receipt.supersededBy !== "string" || receipt.supersededBy.trim() === "") {
      errors.push("SUPERSEDED_WITHOUT_REFERENCE");
    }
  } else if (receipt.supersededBy !== undefined) {
    errors.push("SUPERSEDED_BY_ON_NON_SUPERSEDED");
  }
  if (typeof receipt.evidenceHash !== "string" || !HASH_RE.test(receipt.evidenceHash)) {
    errors.push("INVALID_EVIDENCE_HASH_FORMAT");
  } else if (errors.length === 0) {
    const content = { ...receipt };
    delete content.evidenceHash;
    if (computeEvidenceHash(content) !== receipt.evidenceHash) {
      errors.push("HASH_MISMATCH");
    }
  }
  return { valid: errors.length === 0, errors };
}
