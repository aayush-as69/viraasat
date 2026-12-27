# Runbook

| Task | Command |
|---|---|
| Start everything locally | `make dev` |
| Check settings and the production safety check | `make check-config` |
| Validate policy files | `make check-policies` |
| Load the source registry (no fetching) | `make load-sources` |
| Seed demo accounts (local only) | `VIRAASAT_DEMO_USERS_ENABLED=true python -m viraasat.cli seed --demo-password <choose one>` |
| Run the source monitor once | `cd apps/api && python -m viraasat.worker.monitor` |
| Reset the local database and stored files | `make reset` (asks for confirmation) |
| Rebuild the sample release | `python3 policies/tools/build_sample_release.py` |
| Rebuild the real research draft | `python3 policies/tools/build_real_draft_release.py` |

## When a source changes
The monitor raises a review item. A reviewer reads the source, then either keeps the release, suspends it (procedures become questions) or prepares a new version for independent approval. Rollback restores the previous version; earlier plan snapshots stay readable.

## When a provider fails
Speech and AI features show "not available right now" and typing keeps working. Check the key, the quota counters and the provider status; nothing else depends on them.
