#!/usr/bin/env bash
# Build Cuttlefish host packages from a pinned release tag (deeper clone than --depth 1 main).
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"

TAG="${CUTTLEFISH_TAG:-v1.14.0}"
CF_ROOT=/opt/phonefarm/src/android-cuttlefish-${TAG}

if ! grep -q 'precedence ::ffff:0:0/96  100' /etc/gai.conf 2>/dev/null; then
  printf '\nprecedence ::ffff:0:0/96  100\n' >> /etc/gai.conf
fi
mkdir -p /root/.cargo
cat >/root/.cargo/config.toml <<'EOF'
[net]
git-fetch-with-cli = true
[http]
multiplexing = false
EOF

if [[ ! -d "$CF_ROOT/.git" ]]; then
  git clone --depth 1 --branch "$TAG" https://github.com/google/android-cuttlefish "$CF_ROOT"
fi

# Prefer system Go
if [[ -f "$CF_ROOT/tools/buildutils/installgolang.sh" ]]; then
  cat >"$CF_ROOT/tools/buildutils/installgolang.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x "$CF_ROOT/tools/buildutils/installgolang.sh"
fi

cd "$CF_ROOT"
nohup bash -lc 'tools/buildutils/build_packages.sh; echo CF_TAG_BUILD_EXIT=$?; ls -la *.deb || find . -maxdepth 2 -name "*.deb" -print' \
  >/tmp/cf-tag-build.log 2>&1 &
echo $! >/tmp/cf-tag-build.pid
echo "Started cuttlefish tag build TAG=$TAG pid=$(cat /tmp/cf-tag-build.pid) log=/tmp/cf-tag-build.log"
