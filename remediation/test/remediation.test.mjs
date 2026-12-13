/**
 * Aegis remediation engine — recurrence guard suite.
 * Fails if: ingestion drops or duplicates a finding, the Sekret-Bip
 * sequenced case is labeled anything but BLOCKED, any receipt is invalid
 * or authorizing, a tampered hash passes, or a re-run is not
 * byte-identical.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { createReceipt, validateReceipt, computeEvidenceHash } from "../src/receipt.mjs";
import { runRemediation, RUN_AT } from "../src/remediate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// Inputs are vendored under fixtures/ (real Protect Me 2 + Sarissa engine
// outputs from the 2026-12-02 lifecycle run) so this suite is self-contained
// in any clean clone — it previously read a sibling workspace path that only
// existed on the original build seat, failing 6 of 9 tests anywhere else.
const INPUTS = join(here, "fixtures");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

function loadInputs() {
  return {
    p2Receipts: readJson(join(INPUTS, "p2-receipts.json")),
    sarissaAssessments: readJson(join(INPUTS, "sarissa-assessments.json")),
    sarissaReceipts: readJson(join(INPUTS, "sarissa-receipts.json")),
  };
}

test("validator: issuance round-trips and validates", () => {
  const r = createReceipt({
    application: "aegis",
    repository: "jussray/aegis",
    commitSHA: "e5d006aebdb57c34f23f4daea69748d4e881430d",
    criterion: "aegis/self-test",
    observedAt: RUN_AT,
    evidenceSource: "self-test issuance",
    status: "VERIFIED",
  });
  assert.equal(r.authorizationGranted, false);
  assert.deepEqual(validateReceipt(r), { valid: true, errors: [] });
});

test("validator: hash tamper is detected as HASH_MISMATCH", () => {
  const r = createReceipt({
    application: "aegis",
    repository: "jussray/aegis",
    commitSHA: "e5d006aebdb57c34f23f4daea69748d4e881430d",
    criterion: "aegis/self-test",
    observedAt: RUN_AT,
    evidenceSource: "original source text",
    status: "VERIFIED",
  });
  const tampered = { ...r, evidenceSource: "altered source text" };
  const v = validateReceipt(tampered);
  assert.equal(v.valid, false);
  assert.ok(v.errors.includes("HASH_MISMATCH"));
  // Recomputing the hash over tampered content must differ from the original.
  const { evidenceHash, ...content } = tampered;
  assert.notEqual(computeEvidenceHash(content), r.evidenceHash);
});

test("validator: a granting receipt is unrepresentable", () => {
  assert.throws(
    () =>
      createReceipt({
        application: "aegis",
        repository: "jussray/aegis",
        commitSHA: "e5d006aebdb57c34f23f4daea69748d4e881430d",
        criterion: "aegis/self-test",
        observedAt: RUN_AT,
        evidenceSource: "attempted grant",
        status: "VERIFIED",
        authorizationGranted: true,
      }),
    (err) => err.code === "NON_AUTHORIZING_VIOLATION"
  );
  const r = createReceipt({
    application: "aegis",
    repository: "jussray/aegis",
    commitSHA: "e5d006aebdb57c34f23f4daea69748d4e881430d",
    criterion: "aegis/self-test",
    observedAt: RUN_AT,
    evidenceSource: "honest receipt",
    status: "VERIFIED",
  });
  const forged = { ...r, authorizationGranted: true };
  const v = validateReceipt(forged);
  assert.equal(v.valid, false);
  assert.ok(v.errors.includes("NON_AUTHORIZING_VIOLATION"));
});

test("ingestion completeness: every P2 non-pass finding + every Sarissa failing dimension yields exactly one work order", () => {
  const inputs = loadInputs();
  const { workOrders } = runRemediation(inputs);

  // Independent Sarissa expectation: applicable dimensions scoring > 10
  // (Sarissa law: only a verified dimension scores 10).
  let expectedSarissa = 0;
  for (const a of inputs.sarissaAssessments) {
    for (const d of Object.values(a.dimensions)) {
      if (d.applicable && d.score !== null && d.score > 10) expectedSarissa++;
    }
  }
  assert.equal(expectedSarissa, 40, "fixture drift: Sarissa failing-dimension count changed");
  const sarissaWOs = workOrders.filter((w) => w.source === "sarissa");
  assert.equal(sarissaWOs.length, expectedSarissa);
  // Exactly one per (repo, dimension): no duplicates.
  const keys = sarissaWOs.map((w) => `${w.targetRepository}|${w.criterion}`);
  assert.equal(new Set(keys).size, keys.length);

  // P2: the six known non-pass findings of the 2026-12-02 run.
  const p2WOs = workOrders.filter((w) => w.source === "protect-me-2");
  assert.equal(p2WOs.length, 6);
  const has = (repo, crit) =>
    p2WOs.some((w) => w.targetRepository === repo && w.criterion === crit);
  assert.ok(has("jussray/Sekret-Bip", "tracked-env-files"), "Bip .env.production finding");
  assert.ok(has("jussray/founder-control-room", "dependency-risky-patterns"), "FCR eval( finding");
  assert.ok(has("jussray/founder-control-room", "route-registry-alignment"), "FCR unregistered host");
  assert.ok(has("jussray/founder-control-room", "security-headers-posture"), "FCR headers INFERRED");
  assert.ok(has("jussray/Sekret-Bip", "security-headers-posture"), "Bip headers INFERRED");
  assert.ok(has("jussray/founder-control-room", "tracked-env-files"), "FCR .env.local.example");
  // Passing criteria yield nothing.
  assert.ok(!p2WOs.some((w) => w.criterion === "dependency-lockfile-presence"));

  // Every work order links to a real source receipt hash.
  const sourceHashes = new Set([
    ...inputs.p2Receipts.map((r) => r.evidenceHash),
    ...inputs.sarissaReceipts.map((r) => r.evidenceHash),
  ]);
  for (const w of workOrders) {
    assert.ok(sourceHashes.has(w.sourceEvidenceHash), `${w.id} source link`);
    assert.ok(w.finding.length > 0 && w.severity.length > 0);
  }
  assert.equal(workOrders.length, 46);
});

test("proposal safety labeling: Sekret-Bip untrack is BLOCKED-sequenced; prepare half is a mechanical patch", () => {
  const { workOrders, proposals } = runRemediation(loadInputs());
  const bipWO = workOrders.find(
    (w) => w.targetRepository === "jussray/Sekret-Bip" && w.criterion === "tracked-env-files"
  );
  const bipProps = proposals.filter((p) => p.workOrderId === bipWO.id);
  assert.equal(bipProps.length, 2);

  const blocked = bipProps.find((p) => p.class === "BLOCKED");
  assert.ok(blocked, "the deletion proposal MUST be BLOCKED");
  assert.match(blocked.blockedReason, /SEQUENCED/);
  assert.match(blocked.blockedReason, /Cloudflare Pages/);
  assert.match(blocked.blockedReason, /relocat/i);

  const patch = bipProps.find((p) => p.class === "mechanical-patch");
  assert.ok(patch, "the prepare-only half MUST be a mechanical patch proposal");
  assert.equal(patch.patchFile, "patches/sekret-bip-env-floor.patch");
  const patchPath = join(here, "..", patch.patchFile);
  assert.ok(existsSync(patchPath), "patch file exists in the lane workspace");
  const patchText = readFileSync(patchPath, "utf8");
  assert.ok(patchText.includes(".env.*"), "patch carries the gitignore floor");
  // Names only, empty values: every EXPO_PUBLIC_ assignment in the patch
  // must end at the '=' — no value may ever appear.
  for (const line of patchText.split("\n")) {
    const m = line.match(/EXPO_PUBLIC_[A-Z_]+=(\S*)/);
    if (m) assert.equal(m[1], "", `value leaked for a client key name in patch line: ${line}`);
  }
  assert.ok(!patchText.includes("git rm"), "prepare patch must not delete anything");
});

test("proposals: every proposal carries a guard + rollback; every BLOCKED carries a reason; unreachable repo is BLOCKED", () => {
  const { proposals } = runRemediation(loadInputs());
  for (const p of proposals) {
    assert.ok(p.recurrenceGuard && p.recurrenceGuard.length > 10, `${p.id} guard`);
    assert.ok(p.rollback && p.rollback.length > 10, `${p.id} rollback`);
    assert.ok(p.steps.length >= 1, `${p.id} steps`);
    if (p.class === "BLOCKED") assert.ok(p.blockedReason && p.blockedReason.length > 20, `${p.id} reason`);
    if (p.class === "mechanical-patch") assert.ok(p.patchFile, `${p.id} patchFile`);
  }
  const council = proposals.filter((p) => {
    return p.class === "BLOCKED" && /ULTRATHINK-COUNCIL|unreachable/i.test(p.blockedReason + p.summary);
  });
  assert.equal(council.length, 5, "all 5 ULTRATHINK-COUNCIL proposals BLOCKED (repo unreachable)");
});

test("receipts: one per work order + one per proposal, all valid, all non-authorizing", () => {
  const { workOrders, proposals, receipts } = runRemediation(loadInputs());
  assert.equal(receipts.length, workOrders.length + proposals.length);
  for (const r of receipts) {
    assert.deepEqual(validateReceipt(r), { valid: true, errors: [] });
    assert.equal(r.authorizationGranted, false);
    assert.equal(r.application, "aegis");
  }
  const blockedReceipts = receipts.filter((r) => r.status === "BLOCKED");
  const blockedProposals = proposals.filter((p) => p.class === "BLOCKED");
  assert.equal(blockedReceipts.length, blockedProposals.length);
});

test("determinism: re-run on unchanged inputs is byte-identical", () => {
  const a = runRemediation(loadInputs());
  const b = runRemediation(loadInputs());
  assert.equal(JSON.stringify(a.workOrders), JSON.stringify(b.workOrders));
  assert.equal(JSON.stringify(a.proposals), JSON.stringify(b.proposals));
  assert.equal(JSON.stringify(a.receipts), JSON.stringify(b.receipts));
});

test("guard: engine output contains no secret values (no non-empty env assignments anywhere)", () => {
  const out = runRemediation(loadInputs());
  const text = JSON.stringify(out);
  // The only EXPO_PUBLIC_ mentions allowed are names in prose; none
  // is followed by '=' and a value.
  for (const m of text.matchAll(/EXPO_PUBLIC_[A-Z_]+=(.)/g)) {
    assert.ok(!/[A-Za-z0-9]/.test(m[1]), "env value leaked into engine output");
  }
});
