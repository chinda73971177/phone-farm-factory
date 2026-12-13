# Architecture

## Schéma (Parcours A)

```
Browser UI (:3000)  ──JWT──►  FastAPI API (:8000)  ──►  PostgreSQL
                                    │
                                    │  typed CLI only
                                    ▼
                            phonefarm-engine
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
              Cuttlefish/KVM      ADB/WebRTC     OVS br-phonefarm
              (/dev/kvm)        operator ports   10.88.0.0/24
```

## Control plane

- **web**: React operator dashboard (farm grid, create, console, monitoring)
- **api**: FastAPI + PostgreSQL + JWT auth + audit log
- **engine**: host CLI that owns Cuttlefish process lifecycle

The API never shells arbitrary user input. It calls typed engine commands
(`create-phone`, `start-phone`, `stop-phone`, `reboot-phone`, `phone-status`,
`phone-logs`, …).

## Data plane

- KVM (`/dev/kvm`)
- Cuttlefish (`cvd` / `launch_cvd`)
- ADB for device management and low-latency input / screenshots
- Open vSwitch bridge `br-phonefarm` for phone networking
- Images under `/opt/phonefarm/images`, per-phone disks under `/var/lib/phonefarm/phones`

## Configurations nécessaires

| Fichier / chemin | Rôle |
| --- | --- |
| `.env.example` → `.env` | Secrets et chemins (jamais committer `.env`) |
| `deploy/compose/docker-compose.yml` | Postgres + Web (+ API en mode compose) |
| `deploy/compose/docker-compose.host.yml` | Overlay hôte KVM (volumes engine) |
| `/etc/systemd/system/phonefarm-api.service` | API sur l’hôte pour appeler `phonefarm-engine` |
| `PHONEFARM_ROOT` / `PHONEFARM_VAR` | `/opt/phonefarm`, `/var/lib/phonefarm` |

Voir aussi [tp-final-kvm.md](tp-final-kvm.md) et [phase-1-install.md](phase-1-install.md).

## Multi-node future

Keep engine operations behind a stable CLI/API so a future node agent can:

1. Advertise host capacity
2. Accept provision jobs
3. Report phone/runtime status

Phase 1–7 implement the single-node path only.
