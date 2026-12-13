# Architecture

## Control plane

- **web**: React operator dashboard
- **api**: FastAPI + PostgreSQL + JWT auth
- **engine**: host CLI that owns Cuttlefish process lifecycle

The API never shells arbitrary user input. It calls typed engine commands (`create-phone`, `start-phone`, …).

## Data plane

- KVM (`/dev/kvm`)
- Cuttlefish (`cvd` / `launch_cvd`)
- ADB for device management
- Open vSwitch bridge `br-phonefarm` for phone networking
- QCOW2 / image directories under `/opt/phonefarm` and `/var/lib/phonefarm`

## Multi-node future

Keep engine operations behind a stable CLI/API so a future node agent can:

1. Advertise host capacity
2. Accept provision jobs
3. Report phone/runtime status

Phase 1–7 implement the single-node path only.
