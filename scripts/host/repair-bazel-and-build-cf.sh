#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"

# Keep bazelisk binary, drop conflicting package relationship.
cp -a /usr/bin/bazelisk /usr/local/bin/bazelisk 2>/dev/null || true
cp -a /usr/bin/bazel /usr/local/bin/bazel 2>/dev/null || true
dpkg -r --force-depends bazelisk || true
dpkg -r --force-depends bazel || true
apt-get -y -f install || true

WORKDIR=$(mktemp -d)
cd "$WORKDIR"
cat >bazel <<'EOF'
Section: devel
Priority: optional
Standards-Version: 3.9.2
Package: bazel
Version: 9.3.3
Architecture: amd64
Maintainer: Phone Farm Factory <noreply@localhost>
Description: Virtual package for host bazel binary
EOF
equivs-build bazel
dpkg -i bazel_*.deb
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazelisk
ln -sfn /usr/local/bin/bazelisk /usr/bin/bazel
bazel version | head -n 3

CF=/opt/phonefarm/src/android-cuttlefish-v1.14.0
cd "$CF"

# Avoid apt upgrade which breaks on forced package states.
python3 - <<'PY'
from pathlib import Path
p = Path("tools/buildutils/build_packages.sh")
text = p.read_text(encoding="utf-8")
text2 = text.replace("apt-get -y", "true # phonefarm-skip-apt-get")
# only skip upgrade lines more carefully
lines = []
for line in text.splitlines(True):
    if "apt-get" in line and "upgrade" in line:
        lines.append("true  # phonefarm skipped apt upgrade\n")
    else:
        lines.append(line)
p.write_text("".join(lines), encoding="utf-8")
print("patched", p)
PY

if [[ -f tools/buildutils/installgolang.sh ]]; then
  cat >tools/buildutils/installgolang.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
echo "Using system go: $(go version)"
exit 0
EOF
  chmod +x tools/buildutils/installgolang.sh
fi

nohup bash -lc 'tools/buildutils/build_packages.sh; echo CF_TAG_BUILD_EXIT=$?; ls -la *.deb || find . -maxdepth 2 -name "*.deb"' \
  >/tmp/cf-tag-build.log 2>&1 &
echo $! >/tmp/cf-tag-build.pid
echo "STARTED pid=$(cat /tmp/cf-tag-build.pid)"
