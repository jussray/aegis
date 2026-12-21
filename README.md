# Aegis | Defensive Security Review, Hardening & Incident Triage

**Security hardening and incident-triage guidance for owner-authorized systems.**

Aegis is the defensive remediation layer of the Juss & Co. cybersecurity portfolio. Its installable offline remediation CLI converts supplied Protect Me 2 findings and Sarissa assessments into work orders, remediation proposals and non-authorizing evidence receipts. Versioned review procedures and preflight safeguards accompany the engine.

| Security domain | Documented scope |
|---|---|
| Application security | Owner-authorized source review and hardening guidance |
| Remediation planning | Offline CLI generates work orders, proposals and evidence receipts from supplied findings |
| Secure development | Dependency, secrets and CI/CD control targets |
| Incident triage and recovery | Evidence collection, remediation and rollback procedures |
| Supply-chain assurance | Source archive provenance, SBOM and attestation verification procedures |

**Who it serves:** application security teams, developers and incident-response control owners.

**Security boundary:** Aegis ships an offline proposal engine, versioned skill, Linux desktop launcher packaging and Windows launcher preview source. It never applies patches or grants authority; it is not a deployed response service or staffed SOC. Documented control targets require independent verification; no production access or operational authorization is implied.

---

Defensive, owner-authorized security review, hardening and incident triage. Start with [skill v1](skill%20v1) and [invocation](invocation); use the [preflight supplement](docs/preflight.md) and [Domain 5/10 evidence procedure](docs/evidence.md). See [security policy](SECURITY.md).

This repository ships the remediation CLI and versioned security skill, not a running service or container. Dependabot is the primary updater; additional ecosystem and Renovate examples are inactive. Release workflows build a source archive once, generate SBOMs from those bytes, attest and verify before publication. Repository settings and runtime evidence remain separate gates.

## Developer verification

Requires Node.js 20 or later. Run `npm test` and `npm run install:smoke` to exercise the remediation engine and clean-room installation. The CLI help documents the local input and output contracts. Installer validation also tests the Linux desktop package and Windows preview packaging. These checks do not establish customer fulfillment or a live deployment.

## Customer installation

Customer installation materials and software distribution are intended for authenticated accounts with a verified product entitlement. JussPay is the designated billing authority. Customer download availability has not yet been verified. This public overview is not an installation or access grant. Existing security policies and evidence requirements remain in force.

## Version registry

See [Aegis version records](registry/aegis.json). [Version 1.0](archive/aegis-v1.0.md) preserves the supplied JSC-022 historical record; [version 1.1](skill%20v1) remains the canonical definition. Historical records are archival only and confer no execution authorization. Preserve separate versions rather than overwriting them.
