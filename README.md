# Aeon

## Local development

Install the Node.js version in `.node-version`, pnpm, `just`, and either Podman or Docker with the Compose plugin.

```sh
cp .env.example .env  # first setup only; keep any existing .env
pnpm install --frozen-lockfile
just db start
just db migrate
just dev start
```

The development server defaults to <http://localhost:5173>. Use `just dev logs` to see its output.

`just db start` uses native Podman when `docker` is a Podman shim or Docker is absent. No Compose provider is needed in that mode. Set `DB_RUNTIME=podman` or `DB_RUNTIME=docker` to select a runtime explicitly. Native Podman keeps its own named data volume; switching runtimes does not migrate your existing data.

PostgreSQL listens on `127.0.0.1:5432` by default. If another container uses that port, set `DB_PORT` and update the database URLs in `.env` before creating the container. `POSTGRES_DB` only takes effect on a new volume. If an existing volume is missing `aeon`, create it without resetting the volume:

```sh
./scripts/db/postgres.sh exec sh -c 'createdb -U "$POSTGRES_USER" aeon'
just db migrate
```

### Upgrading from PostgreSQL 18

PostgreSQL 19 cannot use a PostgreSQL 18 data directory directly. If you need the existing data, take a logical backup while PostgreSQL 18 is running, then restore it into a fresh PostgreSQL 19 cluster. Keep the old volume until you have verified the restore. Native Podman uses a new volume ending in `_podman_postgres_19_data` when it creates a container. It reuses an existing container by name, so stop and rename the PostgreSQL 18 container before starting PostgreSQL 19.

If your local data is disposable, run `just db destroy` to remove the old container and volume, then `just db start` and `just db reset` to initialize PostgreSQL 19.

## Checks and builds

`just check` uses TypeScript 7 (`@typescript/native`) for Svelte diagnostics via the experimental tsgo API and for the service worker. SvelteKit still uses TypeScript 6 for its JavaScript compiler API.

```sh
just check
just lint
just test --run
just build
```
