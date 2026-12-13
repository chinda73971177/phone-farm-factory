#!/usr/bin/env bash
set -euo pipefail

PASS=0
FAIL=0
WARN=0

ok() { echo "[OK]  $*"; PASS=$((PASS + 1)); }
warn() { echo "[WARN] $*"; WARN=$((WARN + 1)); }
fail() { echo "[FAIL] $*"; FAIL=$((FAIL + 1)); }

echo "=== Phone Farm Factory host preflight ==="
echo "date: $(date -Is)"
echo

echo "--- OS ---"
if [[ -f /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "os=$PRETTY_NAME id=$ID version=$VERSION_ID"
  if [[ "${ID:-}" == ubuntu && "${VERSION_ID:-}" == 24.04 ]]; then
    ok "Ubuntu 24.04"
  else
    warn "Expected Ubuntu 24.04, found ${PRETTY_NAME:-unknown}"
  fi
else
  fail "/etc/os-release missing"
fi
uname -a
echo

echo "--- CPU architecture ---"
ARCH="$(uname -m)"
echo "arch=$ARCH"
if [[ "$ARCH" == x86_64 ]]; then
  ok "x86_64"
else
  fail "Cuttlefish x86_64 images require x86_64 (found $ARCH)"
fi
if command -v lscpu >/dev/null 2>&1; then
  lscpu | sed -n '1,25p'
fi
echo

echo "--- Hardware virtualization ---"
if grep -qw vmx /proc/cpuinfo; then
  ok "Intel VMX present"
elif grep -qw svm /proc/cpuinfo; then
  ok "AMD SVM present"
else
  fail "CPU flags missing vmx/svm (nested virtualization not exposed)"
fi
if grep -qw hypervisor /proc/cpuinfo; then
  warn "Running as a guest; nested KVM is required"
  VENDOR="$(systemd-detect-virt 2>/dev/null || true)"
  echo "detected_virt=${VENDOR:-unknown}"
fi
echo

echo "--- KVM ---"
if [[ -e /dev/kvm ]]; then
  ls -l /dev/kvm
  ok "/dev/kvm exists"
else
  fail "/dev/kvm missing"
fi
if lsmod | grep -qE '^kvm(_intel|_amd)?'; then
  lsmod | grep -E '^kvm'
  ok "kvm modules loaded"
else
  warn "kvm modules not listed in lsmod yet"
fi
if command -v kvm-ok >/dev/null 2>&1; then
  if kvm-ok; then
    ok "kvm-ok"
  else
    fail "kvm-ok reported KVM unavailable"
  fi
else
  warn "cpu-checker/kvm-ok not installed yet"
fi
echo

echo "--- Resources ---"
nproc
free -h
df -hT /
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT,MODEL
echo

CPUS="$(nproc)"
MEM_KB="$(awk '/MemTotal/ {print $2}' /proc/meminfo)"
MEM_GB=$((MEM_KB / 1024 / 1024))
ROOT_AVAIL_KB="$(df -k / | awk 'NR==2 {print $4}')"
ROOT_AVAIL_GB=$((ROOT_AVAIL_KB / 1024 / 1024))

if (( CPUS >= 4 )); then ok "CPU count $CPUS (>=4)"; else warn "CPU count $CPUS is tight for multiple phones"; fi
if (( MEM_GB >= 5 )); then ok "RAM ~${MEM_GB}Gi"; else fail "RAM too low (~${MEM_GB}Gi)"; fi
if (( ROOT_AVAIL_GB >= 20 )); then ok "root free ~${ROOT_AVAIL_GB}Gi"; else warn "root free ~${ROOT_AVAIL_GB}Gi"; fi
echo

echo "--- GPU ---"
if command -v lspci >/dev/null 2>&1; then
  lspci | grep -iE 'vga|3d|display' || warn "no PCI display device listed"
fi
echo

echo "--- Network ---"
ip -br a
ip route
echo

echo "--- Summary pass=$PASS warn=$WARN fail=$FAIL ---"
if (( FAIL > 0 )); then
  echo "Preflight failed. Enable nested virtualization on the Hyper-V parent, then re-run."
  exit 1
fi
echo "Preflight passed."
exit 0
