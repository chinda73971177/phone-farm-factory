#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# hostname fix
sed -i '/127.0.1.1/d' /etc/hosts
echo '127.0.1.1 kvm' >> /etc/hosts
hostnamectl set-hostname kvm || true

# Prefer IPv4; IPv6 to Google often stalls on this host.
if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi
cat >/root/.wgetrc <<'EOF'
prefer-family = IPv4
inet4_only = on
EOF

apt-get update
apt-get install -y \
  cpu-checker qemu-kvm qemu-system-x86 qemu-utils \
  libvirt-daemon-system libvirt-clients virtinst \
  openvswitch-switch openvswitch-common \
  adb docker.io docker-compose-v2 \
  python3 python3-venv python3-pip \
  git jq make build-essential iptables \
  curl wget ca-certificates

CF=/opt/phonefarm/src/android-cuttlefish
mkdir -p /opt/phonefarm/src
if [[ ! -d "$CF/.git" ]]; then
  git clone --depth 1 https://github.com/google/android-cuttlefish "$CF"
fi

# Use already-installed Go instead of downloading again.
if [[ -f "$CF/tools/buildutils/installgolang.sh" ]]; then
  cat >"$CF/tools/buildutils/installgolang.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
if ! command -v go >/dev/null 2>&1; then
  echo "go is required" >&2
  exit 1
fi
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x "$CF/tools/buildutils/installgolang.sh"
fi

export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"
cd "$CF"
nohup bash -lc 'tools/buildutils/build_packages.sh; echo CF_BUILD_EXIT=$?; ls -la *.deb || true' \
  >/tmp/cf-build.log 2>&1 &
echo $! >/tmp/cf-build.pid
echo "BUILD_STARTED pid=$(cat /tmp/cf-build.pid)"
