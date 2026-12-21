# Aegis | Defensive Security Review, Hardening & Incident Triage

**Security hardening and incident-triage guidance for owner-authorized systems.**

Aegis is the defensive remediation layer of the Juss & Co. cybersecurity portfolio. It provides versioned security review procedures, preflight safeguards, evidence requirements and a vulnerability-reporting policy for teams reviewing their own software.

| Security domain | Documented scope |
|---|---|
| Application security | Owner-authorized source review and hardening guidance |
| Secure development | Dependency, secrets and CI/CD control targets |
| Incident triage and recovery | Evidence collection, remediation and rollback procedures |
| Supply-chain assurance | Source archive provenance, SBOM and attestation verification procedures |

**Who it serves:** application security teams, developers and incident-response control owners.

**Security boundary:** Aegis currently ships a Markdown skill and supporting procedures, not an installed scanner, deployed response service or staffed SOC. Documented control targets require independent verification; no production access or operational authorization is implied.

---

Defensive, owner-authorized security review, hardening and incident triage. Start with [skill v1](skill%20v1) and [invocation](invocation); use the [preflight supplement](docs/preflight.md) and [Domain 5/10 evidence procedure](docs/evidence.md). See [security policy](SECURITY.md).

This repository ships a Markdown skill, not a running service or container. Dependabot is the primary updater; additional ecosystem and Renovate examples are inactive. Release workflows build a source archive once, generate SBOMs from those bytes, attest and verify before publication. Repository settings and runtime evidence remain separate gates.

## Customer installation

Customer installation materials and software distribution are intended for authenticated accounts with a verified product entitlement. JussPay is the designated billing authority. Customer download availability has not yet been verified. This public overview is not an installation or access grant. Existing security policies and evidence requirements remain in force.

## Version registry

See [Aegis version records](registry/aegis.json). [Version 1.0](archive/aegis-v1.0.md) preserves the supplied JSC-022 historical record; [version 1.1](skill%20v1) remains the canonical definition. Historical records are archival only and confer no execution authorization. Preserve separate versions rather than overwriting them.
