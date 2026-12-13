#!/usr/bin/env node
/**
 * Aegis remediation CLI.
 * Usage: node src/cli.mjs --p2 <p2-receipts.json> --assessments <sarissa-assessments.json>
 *        --sarissa-receipts <sarissa-receipts.json> --out <output-dir>
 * Writes aegis-work-orders.json, aegis-proposals.json, aegis-receipts.json
 * into the output dir. Fails closed if any emitted receipt is invalid.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { runRemediation } from "./remediate.mjs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1 || i + 1 >= args.length) throw new Error(`missing --${name}`);
  return args[i + 1];
};

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

const USAGE = `Aegis remediation CLI.

Usage: aegis --p2 <p2-receipts.json> --assessments <sarissa-assessments.json>
       --sarissa-receipts <sarissa-receipts.json> --out <output-dir>
       aegis --help       Show this help.
       aegis --version    Print the package version.

Writes aegis-work-orders.json, aegis-proposals.json, aegis-receipts.json
into the output dir. Fails closed if any emitted receipt is invalid.
Proposals only — Aegis never applies a patch and never grants authority.`;

if (args.includes("--help") || args.includes("-h")) {
  console.log(USAGE);
  process.exit(0);
}
if (args.includes("--version") || args.includes("-v")) {
  const pkg = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8")
  );
  console.log(pkg.version);
  process.exit(0);
}

const { workOrders, proposals, receipts } = runRemediation({
  p2Receipts: readJson(opt("p2")),
  sarissaAssessments: readJson(opt("assessments")),
  sarissaReceipts: readJson(opt("sarissa-receipts")),
});

const outDir = opt("out");
mkdirSync(outDir, { recursive: true });
const dump = (name, data) =>
  writeFileSync(join(outDir, name), JSON.stringify(data, null, 2) + "\n", "utf8");
dump("aegis-work-orders.json", workOrders);
dump("aegis-proposals.json", proposals);
dump("aegis-receipts.json", receipts);

const byClass = {};
for (const p of proposals) byClass[p.class] = (byClass[p.class] ?? 0) + 1;
console.log(
  `aegis: ${workOrders.length} work orders, ${proposals.length} proposals ` +
    `(${Object.entries(byClass).map(([k, v]) => `${k}=${v}`).join(", ")}), ` +
    `${receipts.length} receipts — all valid, all authorizationGranted=false`
);
