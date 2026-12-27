# Deployment guide (prepared, not performed)

Nothing has been deployed or pushed. These steps are for the owner to follow once they decide where to host it.

1. Provision PostgreSQL 16 (pgvector optional) and a persistent disk for `VIRAASAT_STORAGE_DIR`.
2. Set the production variables listed in `docs/env.md`. Generate `VIRAASAT_SECRET_KEY` (32+ random characters) and a Fernet `VIRAASAT_FILE_ENCRYPTION_KEY`; store both in the host's secret manager.
3. Build images: `docker build -t viraasat-api apps/api` and `docker build -t viraasat-web --build-arg VIRAASAT_API_URL=https://<api host> apps/web`. `docker-compose.yml` shows the same wiring for a single machine.
4. Run migrations: `python -m alembic upgrade head`, then `python -m viraasat.cli seed` (sources only; demo accounts stay off).
5. Run `python -m viraasat.cli check-config` with `VIRAASAT_ENV=production`; it must report no problems before the API will start.
6. Decide deliberately whether sample mode stays on (`VIRAASAT_SAMPLE_MODE_ENABLED`). It is fictional and watermarked.
7. Schedule the source monitor (for example daily) as a separate worker.
8. Put both services behind https. Set `VIRAASAT_ALLOWED_ORIGINS` and `VIRAASAT_PUBLIC_BASE_URL` to the public web address.

Before real families use it: complete the reviews listed in `docs/BUILD_STATUS.md`, and have a qualified reviewer approve at least one real release.
