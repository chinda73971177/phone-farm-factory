#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$ROOT/00-preflight.sh"
bash "$ROOT/01-install-virt.sh"
bash "$ROOT/02-configure-host.sh"
bash "$ROOT/03-validate.sh"
# Application stack (engine + compose) when repo is present on the host.
if [[ -f "$ROOT/04-install-app-stack.sh" ]]; then
  bash "$ROOT/04-install-app-stack.sh"
fi
echo "Host system install complete."
