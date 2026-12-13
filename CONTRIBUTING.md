# Contributing

1. Fork and create a feature branch.
2. Keep phases honest: do not ship UI demos that pretend a phone is booted.
3. Prefer small PRs: host scripts, engine, API, or web — not everything at once.
4. Run what you can locally:
   - `docker compose ... up --build`
   - `cd api && pip install -r requirements-dev.txt && pytest` (offline phone-create tests)
   - `bash scripts/host/test-phone-create.sh` (API smoke; Cuttlefish optional)
   - `phonefarm-engine host-facts` on a KVM machine
5. Never commit secrets. Use `.env.example` only.
