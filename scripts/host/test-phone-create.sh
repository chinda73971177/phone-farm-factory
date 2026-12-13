#!/usr/bin/env bash
# Host smoke test: login + create-phone against local API.
#
# Does NOT require a live Cuttlefish boot. Success means:
#   - login works
#   - catalog endpoints respond
#   - POST /api/phones returns a task, OR a clear API/engine error
#
# Usage (API listening on localhost:8000, from repo root):
#   bash scripts/host/test-phone-create.sh
#
# Env (loaded from .env if present):
#   API_BASE              default http://127.0.0.1:8000
#   PHONEFARM_ADMIN_EMAIL
#   PHONEFARM_ADMIN_PASSWORD
#   PHONE_NAME            default smoke-<timestamp>
#
# Offline unit/API tests (no running API or Cuttlefish required):
#   cd api && pip install -r requirements-dev.txt && pytest

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

API_BASE="${API_BASE:-http://127.0.0.1:8000}"
EMAIL="${PHONEFARM_ADMIN_EMAIL:-admin@example.com}"
PASSWORD="${PHONEFARM_ADMIN_PASSWORD:-change-me-admin-password}"
PHONE_NAME="${PHONE_NAME:-smoke-$(date +%s)}"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "[FAIL] missing command: $1" >&2
    exit 1
  }
}

json_get() {
  local expr="$1"
  python3 -c "import json,sys; data=json.load(sys.stdin); print($expr)"
}

need curl
need python3

echo "=== Phone create smoke ($API_BASE) ==="

HEALTH="$(curl -fsS "$API_BASE/api/health" || true)"
if [[ -z "$HEALTH" ]]; then
  echo "[FAIL] API not reachable at $API_BASE/api/health" >&2
  exit 1
fi
echo "[OK] health: $HEALTH"

LOGIN_JSON="$(curl -fsS -X POST "$API_BASE/api/auth/login" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode "username=$EMAIL" \
  --data-urlencode "password=$PASSWORD")"

TOKEN="$(printf '%s' "$LOGIN_JSON" | json_get 'data["access_token"]')"
AUTH="Authorization: Bearer $TOKEN"
echo "[OK] login as $EMAIL"

PROFILES_JSON="$(curl -fsS -H "$AUTH" "$API_BASE/api/profiles")"
IMAGES_JSON="$(curl -fsS -H "$AUTH" "$API_BASE/api/images")"
NETWORKS_JSON="$(curl -fsS -H "$AUTH" "$API_BASE/api/networks")"

PROFILE_COUNT="$(printf '%s' "$PROFILES_JSON" | json_get 'len(data)')"
IMAGE_COUNT="$(printf '%s' "$IMAGES_JSON" | json_get 'len(data)')"
NETWORK_COUNT="$(printf '%s' "$NETWORKS_JSON" | json_get 'len(data)')"
echo "[OK] profiles=$PROFILE_COUNT images=$IMAGE_COUNT networks=$NETWORK_COUNT"

PROFILE_ID="$(printf '%s' "$PROFILES_JSON" | json_get 'next((r["id"] for r in data if r["id"]=="compact"), data[0]["id"] if data else "")')"
IMAGE_ID="$(printf '%s' "$IMAGES_JSON" | json_get 'data[0]["id"] if data else ""')"

if [[ -z "$PROFILE_ID" ]]; then
  echo "[FAIL] no device profiles registered" >&2
  exit 1
fi

if [[ -z "$IMAGE_ID" ]]; then
  echo "[WARN] no Android images registered — create will fail with a clear API error"
  IMAGE_ID="missing-image"
fi

echo "[INFO] creating phone name=$PHONE_NAME profile=$PROFILE_ID image=$IMAGE_ID"

PAYLOAD="$(PHONE_NAME="$PHONE_NAME" IMAGE_ID="$IMAGE_ID" PROFILE_ID="$PROFILE_ID" python3 -c \
  'import json,os; print(json.dumps({"name":os.environ["PHONE_NAME"],"image_id":os.environ["IMAGE_ID"],"profile_id":os.environ["PROFILE_ID"]}))')"

CREATE_HTTP_FILE="$(mktemp)"
CREATE_CODE="$(curl -sS -o "$CREATE_HTTP_FILE" -w '%{http_code}' -X POST "$API_BASE/api/phones" \
  -H "$AUTH" \
  -H 'Content-Type: application/json' \
  -d "$PAYLOAD")"
CREATE_JSON="$(cat "$CREATE_HTTP_FILE")"
rm -f "$CREATE_HTTP_FILE"

echo "[INFO] create HTTP $CREATE_CODE"
printf '%s\n' "$CREATE_JSON" | python3 -m json.tool 2>/dev/null || printf '%s\n' "$CREATE_JSON"

if [[ "$CREATE_CODE" == "200" ]]; then
  TASK_ID="$(printf '%s' "$CREATE_JSON" | json_get 'data["id"]')"
  echo "[OK] task created id=$TASK_ID"
  sleep 1
  TASK_JSON="$(curl -fsS -H "$AUTH" "$API_BASE/api/tasks/$TASK_ID")"
  echo "[INFO] task status:"
  printf '%s\n' "$TASK_JSON" | python3 -m json.tool
  STATUS="$(printf '%s' "$TASK_JSON" | json_get 'data["status"]')"
  MSG="$(printf '%s' "$TASK_JSON" | json_get 'data.get("message","")')"
  case "$STATUS" in
    succeeded|running|pending|failed)
      echo "[OK] smoke passed (task=$STATUS message=$MSG)"
      echo "     Engine/Cuttlefish success is optional for this smoke test."
      exit 0
      ;;
    *)
      echo "[FAIL] unexpected task status: $STATUS" >&2
      exit 1
      ;;
  esac
fi

# Non-200: accept clear validation/engine errors (missing image, engine missing, etc.)
if [[ "$CREATE_CODE" == "400" || "$CREATE_CODE" == "422" || "$CREATE_CODE" == "500" ]]; then
  echo "[OK] smoke passed with clear create error (HTTP $CREATE_CODE)"
  echo "     Install images/engine/Cuttlefish for a full create; not required here."
  exit 0
fi

echo "[FAIL] unexpected create response HTTP $CREATE_CODE" >&2
exit 1
