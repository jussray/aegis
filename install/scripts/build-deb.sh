#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
version=0.1.0
if [ "$#" -gt 0 ]; then out=$1; else out="$root/dist"; fi
mkdir -p "$out"
out=$(cd "$out" && pwd)
stage=$(mktemp -d)
chmod 0755 "$stage"
trap 'rm -rf "$stage"' EXIT HUP INT TERM
mkdir -p "$stage/DEBIAN" "$stage/usr/bin" "$stage/usr/share/applications"
install -m 0755 "$root/install/linux/aegis-workspace" "$stage/usr/bin/aegis-workspace"
install -m 0644 "$root/install/linux/aegis-workspace.desktop" "$stage/usr/share/applications/aegis-workspace.desktop"
cat > "$stage/DEBIAN/control" <<CONTROL
Package: aegis-workspace
Version: $version
Section: web
Priority: optional
Architecture: all
Maintainer: Aegis workspace package author
Depends: xdg-utils
Description: Aegis cloud security workspace launcher
 Opens the hosted Aegis workspace in an existing browser without privileged agents.
CONTROL
dpkg-deb --root-owner-group --build "$stage" "$out/aegis-workspace_0.1.0_all.deb"
