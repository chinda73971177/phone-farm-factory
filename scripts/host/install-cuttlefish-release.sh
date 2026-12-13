#!/usr/bin/env bash
# Install Cuttlefish host packages.
# Prefer Google Artifact Registry apt packages (official path). Fall back to
# downloading .debs from GitHub release assets when AR is unavailable.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
APP_USER="${PHONEFARM_USER:-zidane}"

# Prefer IPv4
if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi

install_from_artifact_registry() {
  local key=/etc/apt/trusted.gpg.d/artifact-registry.asc
  local list=/etc/apt/sources.list.d/android-cuttlefish-artifacts.list
  curl -fsSL https://us-apt.pkg.dev/doc/repo-signing-key.gpg -o "$key"
  chmod a+r "$key"
  echo "deb https://us-apt.pkg.dev/projects/android-cuttlefish-artifacts android-cuttlefish main" >"$list"
  apt-get update
  apt-get install -y cuttlefish-base cuttlefish-user
}

install_from_github_assets() {
  local workdir=/opt/phonefarm/src/cuttlefish-debs
  mkdir -p "$workdir"
  cd "$workdir"
  local tag="${CUTTLEFISH_TAG:-}"
  if [[ -z "$tag" ]]; then
    tag=$(curl -fsSL https://api.github.com/repos/google/android-cuttlefish/releases/latest | jq -r .tag_name)
  fi
  echo "Using android-cuttlefish release assets: $tag"
  local api="https://api.github.com/repos/google/android-cuttlefish/releases/tags/${tag}"
  curl -fsSL "$api" | jq -r '.assets[].browser_download_url' | tee /tmp/cf-assets.txt
  mapfile -t URLS < <(grep -E 'cuttlefish-(base|user|common|integration).*\.deb$' /tmp/cf-assets.txt || true)
  if ((${#URLS[@]} == 0)); then
    local zip_url
    zip_url=$(grep -E '\.zip$' /tmp/cf-assets.txt | head -n1 || true)
    if [[ -n "${zip_url}" ]]; then
      curl -fL --retry 3 -o cuttlefish-debs.zip "$zip_url"
      unzip -o cuttlefish-debs.zip
    else
      echo "No cuttlefish .deb assets found for $tag" >&2
      return 1
    fi
  else
    for url in "${URLS[@]}"; do
      echo "Downloading $url"
      curl -fL --retry 3 -O "$url"
    done
  fi
  shopt -s nullglob
  local debs=(./cuttlefish-*.deb)
  if ((${#debs[@]} == 0)); then
    echo "No deb files present after download" >&2
    return 1
  fi
  dpkg -i "${debs[@]}" || apt-get install -f -y
}

if install_from_artifact_registry; then
  echo "Installed cuttlefish from Artifact Registry"
else
  echo "Artifact Registry install failed; trying GitHub release assets" >&2
  install_from_github_assets
fi

usermod -aG cvdnetwork,kvm,render "$APP_USER" || true
command -v cvd || true
command -v launch_cvd || true
if ! command -v cvd >/dev/null && ! command -v launch_cvd >/dev/null; then
  echo "cuttlefish CLI not found after install" >&2
  exit 1
fi
echo "Cuttlefish packages installed"
