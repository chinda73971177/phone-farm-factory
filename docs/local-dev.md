# Local development

## 1. Copy environment

```bash
cp .env.example .env
```

Set strong values for:

- `PHONEFARM_SECRET_KEY`
- `POSTGRES_PASSWORD`
- `PHONEFARM_ADMIN_PASSWORD`

## 2. Run API + DB + Web with Compose

```bash
docker compose -f deploy/compose/docker-compose.yml --env-file .env up --build
```

On Windows/macOS without `/opt/phonefarm`, Compose may warn about missing volume mounts. That is fine for UI/API development; phone provisioning needs a Linux KVM host.

## 3. API only (optional)

```bash
cd api
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# start Postgres somehow, then:
uvicorn app.main:app --reload --port 8000
```

## 4. Web only (optional)

```bash
cd web
npm install
npm run dev
```

Set `VITE_API_BASE_URL=http://localhost:8000`.

## 5. Engine on a Linux KVM host

```bash
cd engine
python -m venv .venv
source .venv/bin/activate
pip install -e .
phonefarm-engine host-facts
```

## 6. Tests

### Offline API tests (pytest, no Cuttlefish)

Deterministic tests under `api/tests/` cover phone-name validation, login + create-phone (mocked engine), and task ownership scoping.

```bash
cd api
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
pytest
```

### Host smoke: create-phone against a running API

With the API on `localhost:8000` and credentials in `.env` (does **not** require Cuttlefish to succeed):

```bash
bash scripts/host/test-phone-create.sh
```

The script logs in, lists profiles/images/networks, attempts create with the `compact` profile, prints task status, and accepts either a created task or a clear API/engine error.

## Public GitHub checklist

- [ ] No `.env` committed
- [ ] No passwords or private IPs required in docs beyond examples
- [ ] `README.md` explains KVM vs app-only modes
- [ ] `LICENSE` present
- [ ] Screenshots optional; never ship fake phone streams as “working”
