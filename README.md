# Aegis

Defensive, owner-authorized security review, hardening and incident triage. Start with [skill v1](skill%20v1) and [invocation](invocation); use the [preflight supplement](docs/preflight.md) and [Domain 5/10 evidence procedure](docs/evidence.md). See [security policy](SECURITY.md).

This repository ships a Markdown skill, not a running service or container. Dependabot is the primary updater; additional ecosystem and Renovate examples are inactive. Release workflows build a source archive once, generate SBOMs from those bytes, attest and verify before publication. Repository settings and runtime evidence remain separate gates.

## Install

The remediation engine under `remediation/` is installable as a Node CLI.
Requires Node.js >= 20. Zero runtime dependencies.

```sh
git clone https://github.com/jussray/aegis.git
cd aegis
npm install
npm link            # puts the `aegis` CLI on your PATH
aegis --help
aegis --p2 <p2-receipts.json> --assessments <sarissa-assessments.json> \
      --sarissa-receipts <sarissa-receipts.json> --out <output-dir>
npm run install:smoke    # clean-room proof: pack, install into a
                         # scratch consumer dir, run the installed CLI
npm test                 # remediation engine tests
```

Aegis emits work orders and proposals only — it never applies a patch,
and every receipt it writes carries `authorizationGranted: false`.

## Version registry

See [Aegis version records](registry/aegis.json). [Version 1.0](archive/aegis-v1.0.md) preserves the supplied JSC-022 historical record; [version 1.1](skill%20v1) remains the canonical definition. Historical records are archival only and confer no execution authorization. Preserve separate versions rather than overwriting them.
