#!/usr/bin/env bash
# Repair host Bazel for android-cuttlefish v1.14.x package builds on Ubuntu 24.04.
#
# Root cause: bazelisk without a pin pulls Bazel 9.x, which no longer provides
# native sh_binary. debian/rules then fails early with:
#   cat: bazel-bin/build/compilation_mode.txt: No such file or directory
#   *** Bazel install is broken.
#
# Fix: pin Bazelisk to 8.2.1 (v1.14 needs Bazel 8+ for symbolic `macro`;
# Bazel 7 fails analysis; Bazel 9 drops native sh_binary used by debian/rules),
# keep a virtual "bazel" deb for mk-build-deps, skip apt upgrade during package
# builds, and rebuild cuttlefish host .debs.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"

BAZEL_PIN="${CUTTLEFISH_BAZEL_VERSION:-8.2.1}"
TAG="${CUTTLEFISH_TAG:-v1.14.0}"
CF_ROOT="${CUTTLEFISH_SRC:-/opt/phonefarm/src/android-cuttlefish-${TAG}}"
LOG="${CUTTLEFISH_BUILD_LOG:-/tmp/cf-tag-build.log}"
PIDFILE="${CUTTLEFISH_BUILD_PID:-/tmp/cf-tag-build.pid}"

if [[ ! -d "$CF_ROOT/base/cvd" ]]; then
  echo "Missing cuttlefish source at $CF_ROOT" >&2
  exit 1
fi

# Prefer IPv4 for flaky IPv6 GitHub/Gerrit fetches.
if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi

# Keep bazelisk binary, provide a virtual bazel package name for apt deps.
mkdir -p /usr/local/bin
if [[ -x /usr/bin/bazelisk && ! -x /usr/local/bin/bazelisk ]]; then
  cp -a /usr/bin/bazelisk /usr/local/bin/bazelisk
fi
if [[ ! -x /usr/local/bin/bazelisk ]]; then
  curl -fsSL -o /usr/local/bin/bazelisk \
    "https://github.com/bazelbuild/bazelisk/releases/download/v1.25.0/bazelisk-linux-amd64"
  chmod 0755 /usr/local/bin/bazelisk
fi
ln -sfn /usr/local/bin/bazelisk /usr/local/bin/bazel
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazelisk
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazel

if ! dpkg -s bazel >/dev/null 2>&1; then
  apt-get install -y equivs
  WORKDIR=$(mktemp -d)
  cat >"$WORKDIR/bazel" <<EOF
Section: devel
Priority: optional
Standards-Version: 3.9.2
Package: bazel
Version: ${BAZEL_PIN}
Architecture: amd64
Maintainer: Phone Farm Factory <noreply@localhost>
Description: Virtual package for bazelisk-provided bazel binary
EOF
  (cd "$WORKDIR" && equivs-build bazel && dpkg -i --force-conflicts bazel_*.deb)
fi

# Pin Bazel for this workspace (bazelisk reads .bazelversion).
printf '%s\n' "$BAZEL_PIN" >"$CF_ROOT/base/cvd/.bazelversion"
# Also pin tip-of-tree tree if present (same class of failure).
if [[ -d /opt/phonefarm/src/android-cuttlefish/base/cvd ]]; then
  printf '%s\n' "$BAZEL_PIN" >/opt/phonefarm/src/android-cuttlefish/base/cvd/.bazelversion
fi

# cargo-bazel / crate_universe often exceeds the default 600s execute timeout
# on this nested-virt host. Scale Bazel timeouts and raise cargo-bazel budget.
ensure_bazelrc_timeouts() {
  local rc="$1"
  [[ -f "$rc" ]] || touch "$rc"
  if ! grep -q 'phonefarm: cargo-bazel' "$rc" 2>/dev/null; then
    cat >>"$rc" <<'EOF'

# phonefarm: cargo-bazel splice often exceeds default 600s on this host
common --experimental_scale_timeouts=10.0
common --repo_env=CARGO_BAZEL_TIMEOUT=7200
EOF
  fi
}
ensure_bazelrc_timeouts "$CF_ROOT/base/cvd/.bazelrc"
if [[ -f /opt/phonefarm/src/android-cuttlefish/base/cvd/.bazelrc ]]; then
  ensure_bazelrc_timeouts /opt/phonefarm/src/android-cuttlefish/base/cvd/.bazelrc
fi

# Prefer system Go installer stub when present.
if [[ -f "$CF_ROOT/tools/buildutils/installgolang.sh" ]]; then
  cat >"$CF_ROOT/tools/buildutils/installgolang.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x "$CF_ROOT/tools/buildutils/installgolang.sh"
fi

# Skip apt upgrade inside build_packages.sh (can fight forced/virtual packages).
if [[ -f "$CF_ROOT/tools/buildutils/build_packages.sh" ]]; then
  python3 - <<PY
from pathlib import Path
p = Path("$CF_ROOT/tools/buildutils/build_packages.sh")
lines = []
changed = False
for line in p.read_text(encoding="utf-8").splitlines(True):
    if "apt-get" in line and "upgrade" in line and "phonefarm skipped" not in line:
        lines.append("true  # phonefarm skipped apt upgrade\n")
        changed = True
    else:
        lines.append(line)
if changed:
    p.write_text("".join(lines), encoding="utf-8")
    print("patched", p)
else:
    print("already patched or no upgrade line", p)
PY
fi

# libtinfo5 is required by some older host tooling; install if missing.
if ! dpkg -s libtinfo5 >/dev/null 2>&1; then
  tmp=$(mktemp -d)
  curl -fL --retry 3 -o "$tmp/libtinfo5.deb" \
    https://mirrors.edge.kernel.org/ubuntu/pool/universe/n/ncurses/libtinfo5_6.3-2ubuntu0.1_amd64.deb \
    || curl -fL -o "$tmp/libtinfo5.deb" \
    https://launchpad.net/ubuntu/+archive/primary/+files/libtinfo5_6.3-2ubuntu0.1_amd64.deb
  dpkg -i "$tmp/libtinfo5.deb"
fi

export USE_BAZEL_VERSION="$BAZEL_PIN"
cd "$CF_ROOT/base/cvd"
bazel version | head -n 5
bazel build //:build_compilation_mode_txt
test -s bazel-bin/build/compilation_mode.txt
echo "bazel probe ok: $(cat bazel-bin/build/compilation_mode.txt)"

# Long build: do not block the caller.
nohup env USE_BAZEL_VERSION="$BAZEL_PIN" PATH="/usr/local/go/bin:/usr/local/bin:$PATH" \
  bash -lc "cd '$CF_ROOT' && tools/buildutils/build_packages.sh; echo CF_TAG_BUILD_EXIT=\$?; ls -la ../*.deb *.deb 2>/dev/null || find . -maxdepth 3 -name '*.deb' -print" \
  >"$LOG" 2>&1 &
echo $! >"$PIDFILE"
echo "STARTED cuttlefish package build TAG=$TAG bazel=$BAZEL_PIN pid=$(cat "$PIDFILE") log=$LOG"
