# Aegis workspace launcher — engineering preview

This is a browser launcher for the hosted Aegis workspace, not a bootable operating system or local security agent. The separate Node CLI retains the executable name `aegis`; the Debian desktop launcher uses `aegis-workspace`. Neither grants operational authority or changes hosted authentication.

The engineering validation workflow tests the CLI and Linux launcher, inspects the Debian package, and checks that the package does not overwrite the CLI. Windows launcher sources are unsigned and Windows execution remains unverified. The workflow does not publish customer downloads or releases. Customer software distribution remains subject to authenticated entitlement and verified delivery; neither is established by a passing build.

Production deployment, authenticated runtime verification, bootable OS, signed updates, and hardware validation are separate gates.
