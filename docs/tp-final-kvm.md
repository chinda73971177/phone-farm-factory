# TP final — solution basée sur KVM (Parcours A)

This repository implements **Parcours A**: a usable management platform that
really administers virtualized Android phones on **KVM / Cuttlefish** (create,
inventory, start, stop, delete, storage paths, networking, tasks/logs).

## Mapping to the brief

| Exigence | Couverture |
| --- | --- |
| Interface utilisable | React UI (`web/`) — farm grid, create wizard, console |
| Authentification / permissions | JWT login (username or email), roles admin/operator/viewer |
| Inventaire VM / phones | `GET /api/phones`, Overview + Phones pages |
| Création / démarrage / arrêt / suppression | API + engine CLI + UI power controls |
| Stockage | Images under `/opt/phonefarm/images`, disks under `/var/lib/phonefarm` |
| Réseau | OVS `br-phonefarm`, Networks page / API |
| Snapshots | Snapshot model + Storage/Snapshots UI hooks |
| Journalisation | Tasks + `audit_logs` (`GET /api/audit`) |
| Erreurs sensibles | RBAC, owner scoping, engine errors surfaced in UI |
| Fonctionnalité avancée | Live previews, master/broadcast input, bulk APK install, nested Hyper-V path |
| Tests | `api/tests/` |
| Documentation | README + `docs/` |

## Architecture (schéma)

```
Browser UI (:3000)
    │  JWT
    ▼
FastAPI control plane (:8000) ── PostgreSQL
    │  typed CLI only
    ▼
phonefarm-engine ──► Cuttlefish / KVM (/dev/kvm)
                  ──► ADB / WebRTC operator
                  ──► OVS br-phonefarm
```

See also [architecture.md](architecture.md).

## Install / launch

Follow the root [README](../README.md). Never commit `.env` secrets.

Lab operator (optional): set `PHONEFARM_OPERATOR_USERNAME` / `PHONEFARM_OPERATOR_PASSWORD`
in the **host** `.env` only. Login with the username in the UI.

## Example journal (audit)

After a login + phone start, `GET /api/audit` returns rows like:

```json
[
  {
    "action": "auth.login",
    "resource_type": "user",
    "detail": { "username": "zidane" }
  },
  {
    "action": "phone.start",
    "resource_type": "phone",
    "detail": { "name": "zidane-1", "status": "running" }
  }
]
```

## Known limits

- Nested Hyper-V hosts with ~8 GiB RAM support few concurrent phones
- x86_64 Cuttlefish does not run every ARM APK
- Snapshots / multi-hypervisor HA are partial vs a full libvirt cloud
- WebRTC console requires a healthy CVD operator path on the host

## Contributions (template)

Fill before the video / hand-in:

| Membre | Rôle | Contributions principales |
| --- | --- | --- |
| … | … | … |

## Bilan des IA (template)

Per member: tools/models, agents, tokens if known, personal spend.
Group total without double-counting. Mark unavailable fields as « non disponible ».

| Membre | Outils / modèles | Agents | Tokens | Dépenses réelles | Estimations |
| --- | --- | --- | --- | --- | --- |
| … | … | … | non disponible | … | … |

**Total groupe :** …
