#!/usr/bin/env bash
# Install Cuttlefish from GitHub release artifacts when source build fails.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# Prefer IPv4
if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi

WORKDIR=/opt/phonefarm/src/cuttlefish-debs
mkdir -p "$WORKDIR"
cd "$WORKDIR"

# Discover latest release assets matching cuttlefish deb packages.
TAG="${CUTTLEFISH_TAG:-}"
if [[ -z "$TAG" ]]; then
  TAG=$(curl -fsSL https://api.github.com/repos/google/android-cuttlefish/releases/latest | jq -r .tag_name)
fi
echo "Using android-cuttlefish release: $TAG"

API="https://api.github.com/repos/google/android-cuttlefish/releases/tags/${TAG}"
curl -fsSL "$API" | jq -r '.assets[].browser_download_url' | tee /tmp/cf-assets.txt

mapfile -t URLS < <(grep -E 'cuttlefish-(base|user|common|integration).*\.deb$' /tmp/cf-assets.txt || true)
if ((${#URLS[@]} == 0)); then
  # Some releases publish a zip of debs instead of individual assets.
  ZIP_URL=$(grep -E '\.zip$' /tmp/cf-assets.txt | head -n1 || true)
  if [[ -n "${ZIP_URL}" ]]; then
    curl -fL --retry 3 -o cuttlefish-debs.zip "$ZIP_URL"
    unzip -o cuttlefish-debs.zip
  else
    echo "No cuttlefish .deb assets found for $TAG" >&2
    echo "Falling back to stable documented package names from v1.0.0-ish releases is unavailable." >&2
    exit 1
  fi
else
  for url in "${URLS[@]}"; do
    echo "Downloading $url"
    curl -fL --retry 3 -O "$url"
  done
fi

shopt -s nullglob
DEBS=(./cuttlefish-*.deb)
if ((${#DEBS[@]} == 0)); then
  echo "No deb files present after download" >&2
  exit 1
fi

apt-get update
dpkg -i "${DEBS[@]}" || apt-get install -f -y
usermod -aG cvdnetwork,kvm "${PHONEFARM_USER:-zidane}" || true

command -v launch_cvd || command -v cvd
echo "Cuttlefish packages installed from release $TAG"
