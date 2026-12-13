# TP final — solution basée sur KVM (Parcours A)

Ce dépôt répond au **livrable GitHub** du sujet
[`TP final – Développement d’une solution basée sur KVM`](../docs/sujet-tp-final-kvm.pdf)
(Parcours A : plateforme de gestion de VMs Android via KVM / Cuttlefish).

La solution **agit réellement** sur l’hyperviseur (création / démarrage / arrêt /
suppression de phones Cuttlefish), ce n’est pas une maquette consultative.

## Checklist dépôt GitHub (sujet)

| Exigence du PDF | Emplacement dans ce dépôt |
| --- | --- |
| Code source complet | `api/`, `web/`, `engine/`, `deploy/`, `scripts/` |
| README : installation, dépendances, lancement | [README.md](../README.md) |
| Schéma d’architecture + configurations | [architecture.md](architecture.md), `.env.example`, `deploy/compose/` |
| Tests | `api/tests/` (+ `pytest`) |
| Exemple de journal | section [Exemple de journal](#exemple-de-journal) |
| Limites connues | section [Limites connues](#limites-connues) |
| Contribution de chaque membre | section [Contributions](#contributions) |
| Bilan des IA | section [Bilan des IA](#bilan-des-ia) |
| Aucun mot de passe / jeton / secret | `.env` gitignored ; placeholders dans `.env.example` uniquement |

## Mapping Parcours A

| Exigence | Couverture |
| --- | --- |
| Interface utilisable | React UI (`web/`) — farm grid, création, console |
| Authentification / permissions | JWT (username ou email), rôles admin / operator / viewer |
| Inventaire VM / phones | `GET /api/phones`, pages Overview + Phones |
| Création / démarrage / arrêt / suppression | API + `phonefarm-engine` + UI |
| Stockage | Images `/opt/phonefarm/images`, disques `/var/lib/phonefarm` |
| Réseau | OVS `br-phonefarm`, API / page Networks |
| Snapshots | modèle Snapshot + hooks UI Storage |
| Journalisation | Tasks + `audit_logs` (`GET /api/audit`) |
| Erreurs sensibles | RBAC, owner scoping, erreurs engine dans l’UI |
| Fonctionnalité avancée | previews live, master/broadcast input, bulk APK, reboot/bulk APIs, nested Hyper-V |
| Tests | `api/tests/` |
| Documentation | README + `docs/` |

## Schéma d’architecture

```
Browser UI (:3000)
    │  JWT
    ▼
FastAPI control plane (:8000) ── PostgreSQL
    │  typed CLI only (pas de shell arbitraire)
    ▼
phonefarm-engine ──► Cuttlefish / KVM (/dev/kvm)
                  ──► ADB / WebRTC operator
                  ──► OVS br-phonefarm
```

Détail : [architecture.md](architecture.md).

## Configurations nécessaires

1. Copier `.env.example` → `.env` (hôte uniquement ; **ne jamais committer** `.env`).
2. Renseigner `PHONEFARM_SECRET_KEY`, mots de passe DB / admin, et optionnellement
   `PHONEFARM_OPERATOR_USERNAME` / `PHONEFARM_OPERATOR_PASSWORD`.
3. Stack app : `docker compose -f deploy/compose/docker-compose.yml --env-file .env up -d --build`
4. Hôte KVM : `sudo bash scripts/host/install-all.sh` puis enregistrer une image Cuttlefish.

Voir [README.md](../README.md) et [phase-1-install.md](phase-1-install.md).

## Tests

```bash
cd api
pip install -r requirements-dev.txt
pytest
```

Couverture actuelle (hors KVM) : auth username, validation create-phone, agents seed.
Sur hôte KVM : `phonefarm-engine host-facts`, `bash scripts/host/test-phone-create.sh`.

## Exemple de journal

Après login + start phone, `GET /api/audit` renvoie des lignes du type :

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
  },
  {
    "action": "phone.reboot",
    "resource_type": "phone",
    "detail": { "name": "zidane-3", "status": "running", "bulk": true }
  }
]
```

Les tâches async (`GET /api/tasks`) complètent la traçabilité create/start.

## Limites connues

- Nested Hyper-V : viser **8 vCPU / 16 GiB** ; en dessous, risque d’OOM / boots lents.
- Peu de phones Cuttlefish concurrentes sur un seul nœud nested.
- Image x86_64 Cuttlefish ≠ compatibilité Play Store / APK ARM native.
- Snapshots / multi-hyperviseurs HA : partiels vs un cloud libvirt complet.
- Console WebRTC dépend d’un chemin operator CVD sain sur l’hôte.
- Boots nested : souvent plusieurs minutes ; timeouts API start/reboot à 900 s.

## Composants réutilisés vs développés

| Réutilisé | Développé dans ce projet |
| --- | --- |
| KVM, QEMU, Cuttlefish (`cvd`), ADB, OVS | `phonefarm-engine` (lifecycle typé) |
| PostgreSQL, Docker Compose, nginx | FastAPI control plane (auth, RBAC, audit, phones) |
| React / Vite / Tailwind | Dashboard farm, viewer, bulk / broadcast |

## Contributions

| Membre | Rôle | Contributions principales |
| --- | --- | --- |
| Zidane CHINDA | Lead / ops + plateforme | Architecture Parcours A, hôte KVM nested Hyper-V, engine Cuttlefish, API FastAPI, UI React, auth username, console/ADB, bulk endpoints, docs TP, dépôt GitHub |

*(Compléter les autres membres du groupe ici avant la vidéo / rendu.)*

## Bilan des IA

Pour chaque membre : outils/modèles, agents, tokens si connus, dépenses personnelles.
Total groupe **sans double comptage**. Distinguer dépenses réelles et estimations.
Si inaccessible : « non disponible ».

| Membre | Outils / modèles | Agents / sous-agents | Tokens | Dépenses réelles | Estimations |
| --- | --- | --- | --- | --- | --- |
| Zidane CHINDA | Cursor (Composer / Auto), assistance code + debug + déploiement | Agent coding Cursor (implémentation, SSH deploy, UI) | non disponible | Abonnement Cursor (partagé usage perso/études) — montant exact : non disponible | non disponible |

**Total groupe :** non disponible (à finaliser avec tous les membres avant le rendu vidéo).

## Sécurité du dépôt

- Aucun mot de passe, jeton API, clé privée ou `.env` réel dans Git.
- Les scripts locaux de lab (`scripts/windows/_tmp_*`) sont **ignorés** par git.
- Credentials lab (ex. opérateur) uniquement dans le `.env` de l’hôte KVM.
