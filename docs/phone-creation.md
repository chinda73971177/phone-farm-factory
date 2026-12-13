# Phone creation

How operators (and the create wizard) provision a virtual Android phone.

## Create flow

Single-page form (`CreatePhonePage`):

1. **Name** (random suggestion available)
2. **Size** — device profile chips (defaults to `compact`)
3. **Android image** — pre-selected (prefers real CF image over lab stub)
4. **Advanced** (optional) — CPU / RAM / display / network overrides
5. **Create** → `POST /api/phones` → redirect to Phones

API defaults:

| Field | Default |
| --- | --- |
| `project` | `default` |
| `profile_id` | `compact` |
| name / project charset | `[A-Za-z0-9][A-Za-z0-9_-]{0,62}` (path-safe; no `/`, `\`, `..`) |

## Device profiles

Seeded by API bootstrap (`api/app/services/bootstrap.py`) and mirrored in the engine (`DEFAULT_PROFILES`). Existing IDs are stable.

| ID | Role |
| --- | --- |
| `compact` | **Recommended default** for 8 GiB nested Hyper-V / low-RAM hosts (2 vCPU, 1536 MiB, 720×1280 @320) |
| `pixel-like` | Standard phone (1080×1920 @420, 2 GiB) |
| `high-dpi` | Tall high-density display for UI/layout testing |
| `tablet-like` | Tablet form factor (more RAM/disk; needs a larger host) |

List via `GET /api/profiles` or `phonefarm-engine list-profiles`.

## Android images

Images are **host directories** under the configured root (default `/opt/phonefarm/images`). They are not uploaded through the UI.

### Lab stub (seeded)

On API startup, bootstrap tries to create:

```text
{PHONEFARM_IMAGES_ROOT}/lab-stub/README.md
```

and registers a DB row with id `lab-stub` (version `stub`) **only if** that path can be created and stays under the images root. If mkdir fails (permissions, missing parent volume), seeding is skipped (fail closed).

The stub lets the create wizard and API be exercised in lab/UI mode. **It is not bootable.** Launch still requires a real Cuttlefish image.

### Real Cuttlefish image

```bash
phonefarm-engine register-image /opt/phonefarm/images/aosp_cf_x86_64_phone \
  --name aosp_cf --version local

# or
curl -X POST /api/images -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"aosp_cf","version":"local","path":"/opt/phonefarm/images/aosp_cf_x86_64_phone"}'
```

`POST /api/images` rejects paths outside the images root or paths that do not exist.

## Networks

Bootstrap seeds a `phonefarm` network (`10.88.0.0/24`, bridge `br-phonefarm`) when missing. The create wizard treats network as optional.

## Agents

There is **no Agents product feature** in this repo today. Architecture docs mention a future multi-node host agent that would advertise capacity and accept provision jobs; Phase 1–7 remain single-node (API → typed engine CLI on one KVM host). Phone creation does not currently attach or schedule “agents.”

## Related paths

- Wizard: `web/src/pages/CreatePhonePage.tsx`
- Schema: `api/app/schemas.py` (`PhoneCreate`)
- Bootstrap / seeds: `api/app/services/bootstrap.py`
- Engine profiles: `engine/src/phonefarm_engine/models.py`
