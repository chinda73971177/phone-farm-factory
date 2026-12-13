#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

echo "=== Installing virtualization and host packages ==="
# Prefer IPv4; this guest's IPv6 path to Google stalls wget for minutes.
if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi
cat >/root/.wgetrc <<'EOF'
prefer-family = IPv4
inet4_only = on
EOF

apt-get update
apt-get install -y \
  ca-certificates curl wget gnupg lsb-release software-properties-common \
  cpu-checker qemu-kvm qemu-system-x86 qemu-utils \
  libvirt-daemon-system libvirt-clients virtinst libvirt-daemon-driver-qemu \
  bridge-utils \
  openvswitch-switch openvswitch-common \
  android-sdk-platform-tools-common adb fastboot \
  docker.io docker-compose-v2 \
  python3 python3-venv python3-pip python3-dev \
  git rsync unzip zip jq make gcc g++ pkg-config \
  build-essential \
  iptables iptables-persistent nftables \
  pciutils usbutils \
  acl openssl \
  net-tools iproute2 dnsutils \
  systemd-timesyncd

# Cuttlefish host packages (official Google packaging flow)
apt-get install -y \
  git devscripts equivs config-package-dev debhelper-compat golang curl \
  libprotobuf-dev protobuf-compiler libnl-3-dev libnl-genl-3-dev \
  libcap-dev libudev-dev libdrm-dev libwayland-dev libx11-dev \
  clang llvm ninja-build cmake

CUTTLEFISH_DIR=/opt/phonefarm/src/android-cuttlefish
mkdir -p /opt/phonefarm/src
if [[ ! -d "$CUTTLEFISH_DIR/.git" ]]; then
  git clone --depth 1 https://github.com/google/android-cuttlefish "$CUTTLEFISH_DIR"
else
  git -C "$CUTTLEFISH_DIR" fetch --depth 1 origin
  git -C "$CUTTLEFISH_DIR" reset --hard FETCH_HEAD
fi

echo "Building Cuttlefish Debian packages (this can take several minutes)..."
pushd "$CUTTLEFISH_DIR" >/dev/null
if command -v go >/dev/null 2>&1 && [[ -f tools/buildutils/installgolang.sh ]]; then
  cat > tools/buildutils/installgolang.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x tools/buildutils/installgolang.sh
fi
if [[ -x tools/buildutils/build_packages.sh ]]; then
  if tools/buildutils/build_packages.sh; then
    shopt -s nullglob
    DEBS=(./cuttlefish-base_*.deb ./cuttlefish-user_*.deb ./cuttlefish-common_*.deb ./cuttlefish-integration_*.deb)
    if ((${#DEBS[@]})); then
      dpkg -i "${DEBS[@]}" || apt-get install -f -y
    else
      echo "WARNING: no cuttlefish debs produced; listing workspace:"
      ls -la
    fi
  else
    echo "WARNING: Cuttlefish source build failed."
    echo "Control plane can still run. Retry later with:"
    echo "  sudo bash scripts/host/fix-bazel-equivs.sh"
    echo "  sudo CUTTLEFISH_TAG=v1.14.0 bash scripts/host/build-cuttlefish-tag.sh"
    echo "  or fix tip-of-tree rust/cargo build under /opt/phonefarm/src/android-cuttlefish"
  fi
else
  echo "WARNING: tools/buildutils/build_packages.sh missing in android-cuttlefish"
fi
popd >/dev/null

systemctl enable --now libvirtd || systemctl enable --now libvirt-daemon.socket || true
systemctl enable --now openvswitch-switch
systemctl enable --now docker

echo "Package install complete."
dpkg -l qemu-system-x86 libvirt-daemon-system openvswitch-switch adb docker.io | awk '/^ii/{print}'
command -v adb
command -v virsh
command -v ovs-vsctl
command -v docker
command -v qemu-system-x86_64
echo "=== 01-install-virt done ==="
