#!/usr/bin/env bash
set -euo pipefail

PASS=0
FAIL=0
ok() { echo "[OK]  $*"; PASS=$((PASS + 1)); }
fail() { echo "[FAIL] $*"; FAIL=$((FAIL + 1)); }

need_cmd() {
  if command -v "$1" >/dev/null 2>&1; then ok "command $1"; else fail "missing command $1"; fi
}

echo "=== Phone Farm Factory host validation ==="
need_cmd qemu-system-x86_64
need_cmd virsh
need_cmd ovs-vsctl
need_cmd adb
need_cmd docker
need_cmd python3

if [[ -e /dev/kvm ]]; then ok "/dev/kvm"; else fail "/dev/kvm"; fi
if command -v kvm-ok >/dev/null 2>&1 && kvm-ok >/dev/null; then ok "kvm-ok"; else fail "kvm-ok"; fi

if systemctl is-active --quiet libvirtd || systemctl is-active --quiet virtqemud || systemctl is-active --quiet libvirtd.socket; then
  ok "libvirt active"
else
  fail "libvirt inactive"
fi

if systemctl is-active --quiet openvswitch-switch; then ok "openvswitch"; else fail "openvswitch"; fi
if systemctl is-active --quiet docker; then ok "docker"; else fail "docker"; fi
if systemctl is-active --quiet phonefarm-net; then ok "phonefarm-net"; else fail "phonefarm-net"; fi

if ovs-vsctl br-exists br-phonefarm; then ok "OVS br-phonefarm"; else fail "OVS br-phonefarm missing"; fi
if ip -4 addr show br-phonefarm | grep -q '10.88.0.1/24'; then ok "OVS gateway 10.88.0.1"; else fail "OVS gateway missing"; fi

MGMT_IP="$(ip -4 -br addr show eth0 | awk '{print $3}')"
if [[ "$MGMT_IP" == 192.168.1.200/24 ]]; then ok "management IP preserved"; else fail "management IP unexpected: ${MGMT_IP:-none}"; fi

if [[ -d /opt/phonefarm/images && -d /var/lib/phonefarm ]]; then ok "application directories"; else fail "application directories"; fi

if command -v virsh >/dev/null 2>&1; then
  if virsh capabilities | grep -q kvm; then ok "libvirt kvm capability"; else fail "libvirt kvm capability missing"; fi
fi

if docker info >/dev/null 2>&1; then ok "docker info"; else fail "docker info"; fi

if dpkg -l | grep -q '^ii  cuttlefish-base'; then
  ok "cuttlefish-base installed"
elif command -v launch_cvd >/dev/null 2>&1 || command -v cvd >/dev/null 2>&1; then
  ok "cuttlefish CLI present"
else
  echo "[WARN] cuttlefish packages/CLI not installed yet (control plane can still run)"
fi

echo "--- Summary pass=$PASS fail=$FAIL ---"
if (( FAIL > 0 )); then
  exit 1
fi
echo "Host validation passed."
