#!/usr/bin/env bash
# Provide a Debian 'bazel' package that wraps the already-installed bazelisk binary.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get install -y equivs
WORKDIR=$(mktemp -d)
cd "$WORKDIR"
cat >bazel <<'EOF'
Section: devel
Priority: optional
Standards-Version: 3.9.2
Package: bazel
Version: 9.3.3
Architecture: amd64
Maintainer: Phone Farm Factory <noreply@localhost>
Depends: 
Description: Virtual package for bazelisk-provided bazel binary
 Provides the bazel package name expected by cuttlefish-common-build-deps.
EOF
equivs-build bazel
# bazelisk package Conflicts: bazel — force so mk-build-deps can resolve Depends: bazel
dpkg -i --force-conflicts bazel_*.deb
command -v bazel
bazel version | head -n 5
echo "bazel equivs package installed"
