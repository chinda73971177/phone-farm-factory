#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_USER="${PHONEFARM_USER:-zidane}"

echo "=== Installing Phone Farm Factory application stack ==="

# Engine + API deps on host (API needs host PATH to call phonefarm-engine)
python3 -m venv /opt/phonefarm/venv
/opt/phonefarm/venv/bin/pip install -U pip
/opt/phonefarm/venv/bin/pip install -e "$ROOT/engine"
/opt/phonefarm/venv/bin/pip install -r "$ROOT/api/requirements.txt"
ln -sfn /opt/phonefarm/venv/bin/phonefarm-engine /usr/local/bin/phonefarm-engine

# Env file
if [[ ! -f "$ROOT/.env" ]]; then
  cp "$ROOT/.env.example" "$ROOT/.env"
  # Generate secrets for this host install
  SECRET=$(openssl rand -hex 24)
  ADMIN_PASS=$(openssl rand -hex 12)
  sed -i "s/change-me-to-a-long-random-string/${SECRET}/" "$ROOT/.env"
  sed -i "s/change-me-db-password/${ADMIN_PASS}/" "$ROOT/.env"
  sed -i "s/change-me-admin-password/${ADMIN_PASS}/" "$ROOT/.env"
  # Web uses same-origin /api via nginx; allow LAN origin if UI still calls API directly.
  HOST_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
  if [[ -n "${HOST_IP:-}" ]]; then
    sed -i "s|^PHONEFARM_CORS_ORIGINS=.*|PHONEFARM_CORS_ORIGINS=http://localhost:5173,http://localhost:3000,http://${HOST_IP}:3000|" "$ROOT/.env" || true
  fi
  sed -i 's|^VITE_API_BASE_URL=.*|VITE_API_BASE_URL=|' "$ROOT/.env" || true
  chown "$APP_USER:$APP_USER" "$ROOT/.env"
  chmod 600 "$ROOT/.env"
  echo "Wrote $ROOT/.env (admin password also stored there)."
fi

# Ensure compose env vars exist
set -a
# shellcheck disable=SC1091
source "$ROOT/.env"
set +a

cd "$ROOT/deploy/compose"
# Postgres + Web in Docker. API runs on the host so it can invoke phonefarm-engine.
docker compose \
  -f docker-compose.yml \
  --env-file "$ROOT/.env" \
  up -d --build postgres web

# Point local DATABASE_URL at published postgres port for host API
if grep -q '^DATABASE_URL=' "$ROOT/.env"; then
  sed -i 's|^DATABASE_URL=.*|DATABASE_URL=postgresql+psycopg://'"${POSTGRES_USER:-phonefarm}"':'"${POSTGRES_PASSWORD:-phonefarm}"'@127.0.0.1:5432/'"${POSTGRES_DB:-phonefarm}"'|' "$ROOT/.env"
else
  echo "DATABASE_URL=postgresql+psycopg://${POSTGRES_USER:-phonefarm}:${POSTGRES_PASSWORD:-phonefarm}@127.0.0.1:5432/${POSTGRES_DB:-phonefarm}" >>"$ROOT/.env"
fi

install -m 0644 "$ROOT/deploy/systemd/phonefarm-api.service" /etc/systemd/system/phonefarm-api.service
# Rewrite checkout paths into the installed unit
sed -i "s|__PHONEFARM_ROOT__|$ROOT|g" /etc/systemd/system/phonefarm-api.service
systemctl daemon-reload
systemctl restart phonefarm-api.service || systemctl enable --now phonefarm-api.service

echo "=== App stack is up ==="
echo "UI:  http://$(hostname -I | awk '{print $1}'):3000"
echo "API: http://$(hostname -I | awk '{print $1}'):8000/api/health"
echo "Admin email: ${PHONEFARM_ADMIN_EMAIL:-admin@example.com}"
echo "Check $ROOT/.env for generated passwords."
phonefarm-engine host-facts || true
systemctl --no-pager --full status phonefarm-api.service | sed -n '1,20p' || true
curl -fsS "http://127.0.0.1:8000/api/health" || true
echo
