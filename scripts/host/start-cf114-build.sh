#!/usr/bin/env bash
set -euo pipefail
export PATH="/usr/local/go/bin:/usr/local/bin:$PATH"
cd /opt/phonefarm/src/android-cuttlefish-v1.14.0
nohup bash -lc 'tools/buildutils/build_packages.sh; echo CF_TAG_BUILD_EXIT=$?; ls -la *.deb || find . -maxdepth 2 -name "*.deb"' \
  >/tmp/cf-tag-build.log 2>&1 &
echo $! >/tmp/cf-tag-build.pid
echo "STARTED pid=$(cat /tmp/cf-tag-build.pid)"
