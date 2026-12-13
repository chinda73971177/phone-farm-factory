# Phone Farm Factory

Open-source Android cloud-phone platform for Ubuntu + KVM + Cuttlefish.

Create, boot, manage, and remotely operate virtual Android smartphones from a web UI. Application services run in Docker; virtualization stays on the Linux host.

This repository is the **GitHub livrable** for **TP final KVM — Parcours A**
(real administration of virtualized Android phones). Full mapping to the subject PDF,
architecture, journal example, limits, contributions, and AI bilan:
**[docs/tp-final-kvm.md](docs/tp-final-kvm.md)** · subject:
[docs/sujet-tp-final-kvm.pdf](docs/sujet-tp-final-kvm.pdf).

## What you get

- Host install scripts for QEMU/KVM, libvirt, Open vSwitch, ADB, and Cuttlefish
- `phonefarm-engine` CLI for image registration and phone lifecycle
- FastAPI control plane with auth, RBAC, phones, images, tasks, monitoring, audit
- React dashboard with create-phone form, farm grid, and console / ADB control
- Docker Compose for PostgreSQL + Web (API on host via systemd when using KVM)

## Dependencies

| Layer | Needs |
| --- | --- |
| App stack only | Docker + Docker Compose; optional Node 20+, Python 3.11+ |
| Real phones | Ubuntu 22.04/24.04 x86_64, `/dev/kvm`, **8 vCPU / 16 GiB recommended**, 60+ GiB disk, Cuttlefish image |

## Architecture

```
Browser UI ──► FastAPI API ──► phonefarm-engine CLI ──► Cuttlefish/KVM
                    │
                    └── PostgreSQL
```

- **Single-node first**, designed so a future compute-node agent can manage more hosts
- Immutable Android system images + per-phone persistent disks
- OVS bridge `br-phonefarm` (`10.88.0.0/24`) without moving the management NIC
- Detail + configs: [docs/architecture.md](docs/architecture.md)

## Livrables GitHub (sujet)

| Requis | Où |
| --- | --- |
| Code source complet | ce dépôt (`api/`, `web/`, `engine/`, …) |
| README install / deps / lancement | ci-dessous |
| Architecture + configs | [docs/architecture.md](docs/architecture.md), `.env.example` |
| Tests + journal + limites | `api/tests/`, [docs/tp-final-kvm.md](docs/tp-final-kvm.md) |
| Contributions + bilan IA | [docs/tp-final-kvm.md](docs/tp-final-kvm.md) |
| Pas de secrets | `.env` ignoré ; placeholders dans `.env.example` seulement |

## Installation / lancement

### Quick start (app stack only)

```bash
git clone https://github.com/chinda73971177/phone-farm-factory.git
cd phone-farm-factory
cp .env.example .env
# edit secrets in .env — never commit real passwords

docker compose -f deploy/compose/docker-compose.yml --env-file .env up -d --build
```

- Web UI: http://localhost:3000
- API docs: http://localhost:8000/docs
- Default admin comes from `.env` (`PHONEFARM_ADMIN_EMAIL` / `PHONEFARM_ADMIN_PASSWORD`)
- Optional operator: set `PHONEFARM_OPERATOR_USERNAME` + `PHONEFARM_OPERATOR_PASSWORD`, then sign in with **username**

The API container can start without KVM. Phone create/start will fail until the host engine + Cuttlefish are installed.

## Full host install (Ubuntu KVM)

```bash
sudo bash scripts/host/00-preflight.sh
sudo bash scripts/host/01-install-virt.sh      # packages + build Cuttlefish debs
# optional fallback if tip-of-tree Cuttlefish fails to build:
# sudo CUTTLEFISH_TAG=v1.14.0 bash scripts/host/build-cuttlefish-tag.sh
sudo bash scripts/host/02-configure-host.sh    # dirs, OVS, groups, sysctl
sudo bash scripts/host/03-validate.sh
sudo bash scripts/host/04-install-app-stack.sh # engine venv + postgres/web + host API
```

Or:

```bash
sudo bash scripts/host/install-all.sh
```

On the KVM host, PostgreSQL and the web UI run in Docker; the API runs as `phonefarm-api.service` so it can call `phonefarm-engine` on the host.

### Nested Hyper-V note

If Ubuntu runs under Hyper-V, enable nested virtualization on the parent first:

```powershell
# on the Windows Hyper-V host
pwsh -File scripts/windows/enable-nested-virt.ps1
```

Confirm inside the guest:

```bash
test -e /dev/kvm && kvm-ok
```

### Register an Android image

1. Download/unpack an official Cuttlefish x86_64 image into `/opt/phonefarm/images/<name>`
2. Register it:

```bash
phonefarm-engine register-image /opt/phonefarm/images/<name> --name aosp_cf --version local
# and/or POST /api/images
```

3. Create a phone from the UI wizard or:

```bash
phonefarm-engine create-phone --name demo --image-id <id> --profile-id fast
```

> x86_64 Cuttlefish does **not** run every ARM APK natively. Nested Hyper-V
> needs nested virtualization enabled; prefer **8 vCPU / 16 GiB** for the guest.

## Tests

```bash
cd api && pip install -r requirements-dev.txt && pytest
```

## Repository layout

```
api/                 FastAPI control plane
web/                 React + TypeScript UI
engine/              Host-side Cuttlefish lifecycle engine
deploy/compose/      Docker Compose stack
scripts/host/        Ubuntu install/validate scripts
scripts/windows/     Hyper-V nested-virt helper
docs/                Phase and operator docs
```

## Security

- Never commit `.env`, SSH passwords, TLS keys, or phone disk images
- Change bootstrap admin and DB passwords before exposing the UI
- API does not accept raw shell commands from the browser
- Phones are owner-scoped; admins can see all instances
- Keep ADB bound to authorized instance serials/ports only

## Development

See [docs/local-dev.md](docs/local-dev.md) and [docs/phase-1-install.md](docs/phase-1-install.md).

## License

MIT — see [LICENSE](LICENSE).
