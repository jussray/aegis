# Aegis Security Workspace — installer preview 0.1.0

This installs a browser launcher for https://www.aegis.jussco.company/ only. It is not a bootable OS, local security agent, or offline security engine. The hosted service retains authentication and authorization. No login credentials or API secrets ship with the installer.

## Windows
Download the Windows ZIP from a passing installer-preview Actions artifact, extract both CMD files, review them and run Install-Aegis.cmd. It creates a per-user Start-menu shortcut and refuses to replace an existing launcher. Unsigned and not an MSI. Windows execution and sign-in remain unverified; do not bypass Windows security warnings.

## Debian / Ubuntu
Download aegis-workspace_0.1.0_all.deb from the same Actions artifact and review it before installing through the operating system's package manager. Open Aegis Security Workspace from the desktop menu, or run aegis. The launcher uses a Chromium app window when available, otherwise the default browser. xdg-utils is required.

## Local verification
Run:
- python3 -m unittest discover -s install/tests -v
- sh install/scripts/build-deb.sh dist
- dpkg-deb --info dist/aegis-workspace_0.1.0_all.deb

The CI workflow creates unsigned preview artifacts only; it does not publish a release, deploy, scan devices, enable inference, or authorize recovery.

## Outstanding gates
Owner sign-in, production monitoring receipts, backend integration and privileged authorization are unverified in this repository. The separately failing scheduled security settings check requires authorized configuration of AEGIS_READ_TOKEN, not a disabled or skipped check. True bootable OS functionality requires a separate threat model, OS base, secure update system and hardware validation.
