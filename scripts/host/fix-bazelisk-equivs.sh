#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get install -y equivs

# Ensure binary exists
if [[ ! -x /usr/local/bin/bazelisk ]]; then
  curl -fL -o /usr/local/bin/bazelisk \
    https://github.com/bazelbuild/bazelisk/releases/download/v1.25.0/bazelisk-linux-amd64
  chmod +x /usr/local/bin/bazelisk
fi
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazelisk
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazel

# Drop conflicting dummy bazel if present
dpkg -r --force-depends bazel 2>/dev/null || true

WORKDIR=$(mktemp -d)
cd "$WORKDIR"
cat >bazelisk <<'EOF'
Section: devel
Priority: optional
Standards-Version: 3.9.2
Package: bazelisk
Version: 1.29.0
Architecture: amd64
Maintainer: Phone Farm Factory <noreply@localhost>
Provides: bazel
Description: Virtual package wrapping host bazelisk binary
EOF
equivs-build bazelisk
dpkg -i bazelisk_*.deb
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazelisk
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazel
bazel version | head -n 4
echo "bazelisk equivs installed"
