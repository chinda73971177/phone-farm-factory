#!/usr/bin/env bash
set -euo pipefail
TARGET_DIR="${1:-/opt/phonefarm/images/aosp_cf}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

if [[ ! -d "$TARGET_DIR" ]]; then
  echo "Missing $TARGET_DIR — run fetch-aosp-cf-image.sh first" >&2
  exit 1
fi
# Require at least one guest image artifact.
if ! ls "$TARGET_DIR"/*.img >/dev/null 2>&1 && [[ ! -f "$TARGET_DIR/super.img" ]]; then
  echo "No *.img found under $TARGET_DIR yet" >&2
  ls -la "$TARGET_DIR" | head -40 >&2
  exit 1
fi

/opt/phonefarm/venv/bin/python - <<PY
from pathlib import Path
from phonefarm_engine.images import register_local_image
img = register_local_image(
    name="AOSP Cuttlefish x86_64 phone",
    version="aosp-android-latest-release",
    path=Path("$TARGET_DIR"),
    image_id="aosp-cf-x86_64",
)
print(img.model_dump())
PY

# Also seed/update API DB row so the UI can select it.
set -a
# shellcheck disable=SC1091
source "$ROOT/.env"
set +a
TOKEN=$(curl -fsS -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode "username=${PHONEFARM_ADMIN_EMAIL}" \
  --data-urlencode "password=${PHONEFARM_ADMIN_PASSWORD}" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["access_token"])')

# Prefer create; ignore if already exists.
curl -sS -X POST http://127.0.0.1:8000/api/images \
  -H "Authorization: Bearer ${TOKEN}" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"AOSP Cuttlefish x86_64 phone\",\"version\":\"aosp-android-latest-release\",\"arch\":\"x86_64\",\"path\":\"${TARGET_DIR}\"}" \
  || true

echo
/opt/phonefarm/venv/bin/phonefarm-engine list-images
echo REGISTER_OK
