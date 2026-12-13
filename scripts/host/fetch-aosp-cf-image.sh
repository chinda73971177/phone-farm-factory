#!/usr/bin/env bash
# Fetch a real bootable AOSP Cuttlefish Android image + matching host tools.
set -euo pipefail
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"

TARGET_DIR="${1:-/opt/phonefarm/images/aosp_cf}"
BUILD="${CVD_DEFAULT_BUILD:-aosp-android-latest-release/aosp_cf_x86_64_only_phone-userdebug}"
LOG="${CVD_FETCH_LOG:-/tmp/cvd-fetch-aosp.log}"

echo "=== Fetching Android CF image ==="
echo "build=$BUILD"
echo "dir=$TARGET_DIR"
echo "log=$LOG"

# Free space from failed source builds / bazel caches if needed.
df -h "$TARGET_DIR" 2>/dev/null || df -h /
if [[ "${CVD_CLEAN_CACHES:-1}" == "1" ]]; then
  rm -rf /root/.cache/bazel /home/zidane/.cache/bazel /tmp/cf-bazel8-probe.log 2>/dev/null || true
  # Old tip-of-tree checkouts are huge; keep v1.14 if present but drop tip src if low space.
  AVAIL_KB=$(df -Pk /opt | awk 'NR==2{print $4}')
  if [[ "${AVAIL_KB:-0}" -lt 20000000 ]]; then
    echo "Low disk; pruning /opt/phonefarm/src/android-cuttlefish tip tree if present"
    rm -rf /opt/phonefarm/src/android-cuttlefish 2>/dev/null || true
  fi
fi

# CVD may expect virtaccess group on some hosts.
if ! getent group virtaccess >/dev/null; then
  groupadd virtaccess || true
fi
usermod -aG kvm,cvdnetwork,render,virtaccess zidane 2>/dev/null || true
usermod -aG kvm,cvdnetwork,render,virtaccess root 2>/dev/null || true

mkdir -p "$TARGET_DIR"
chown -R zidane:zidane "$(dirname "$TARGET_DIR")" 2>/dev/null || true

# Run fetch as zidane so CVD HOME/cache is writable.
nohup sudo -u zidane -H env HOME=/home/zidane PATH="$PATH" \
  bash -lc "cvd fetch --default_build='$BUILD' --target_directory='$TARGET_DIR' --max_cache_size_gb=20; echo CVD_FETCH_EXIT=\$?" \
  >"$LOG" 2>&1 &
echo $! >/tmp/cvd-fetch.pid
echo "Started cvd fetch pid=$(cat /tmp/cvd-fetch.pid) log=$LOG"
echo "Monitor: tail -f $LOG"
