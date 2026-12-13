#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT/deploy/compose"
docker compose --env-file "$ROOT/.env" stop api 2>/dev/null || true
docker compose --env-file "$ROOT/.env" rm -f api 2>/dev/null || true
bash "$ROOT/scripts/host/04-install-app-stack.sh"
