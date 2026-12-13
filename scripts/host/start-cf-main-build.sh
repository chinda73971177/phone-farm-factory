#!/usr/bin/env bash
set -euo pipefail
export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"
export DEBIAN_FRONTEND=noninteractive

CF=/opt/phonefarm/src/android-cuttlefish
# Tip-of-tree still needs a pin: unpinned bazelisk pulls 9.x and debian/rules
# fails with "Bazel install is broken". Prefer 8.2.1 unless overridden.
BAZEL_PIN="${CUTTLEFISH_BAZEL_VERSION:-8.2.1}"
cd "$CF"

if [[ -d "$CF/base/cvd" ]]; then
  printf '%s\n' "$BAZEL_PIN" >"$CF/base/cvd/.bazelversion"
fi

if [[ -f tools/buildutils/installgolang.sh ]]; then
  cat >tools/buildutils/installgolang.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x tools/buildutils/installgolang.sh
fi

# Skip disruptive apt upgrade if present
python3 - <<'PY'
from pathlib import Path
p = Path("tools/buildutils/build_packages.sh")
if p.exists():
    lines = []
    for line in p.read_text(encoding="utf-8").splitlines(True):
        if "apt-get" in line and "upgrade" in line:
            lines.append("true  # phonefarm skipped apt upgrade\n")
        else:
            lines.append(line)
    p.write_text("".join(lines), encoding="utf-8")
PY

mkdir -p /root/.cargo
cat >/root/.cargo/config.toml <<'EOF'
[net]
git-fetch-with-cli = true
[http]
multiplexing = false
EOF

nohup env USE_BAZEL_VERSION="$BAZEL_PIN" PATH="/usr/local/go/bin:/usr/local/bin:$PATH" \
  bash -lc 'tools/buildutils/build_packages.sh; echo CF_MAIN_BUILD_EXIT=$?; ls -la *.deb || find . -maxdepth 3 -name "cuttlefish-*.deb"' \
  >/tmp/cf-main-build.log 2>&1 &
echo $! >/tmp/cf-main-build.pid
echo "STARTED tip-of-tree build bazel=$BAZEL_PIN pid=$(cat /tmp/cf-main-build.pid) log=/tmp/cf-main-build.log"
