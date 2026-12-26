# Docker Deployment Guide

Purpose: how to run Monochrome and optional PocketBase containers with Docker Compose. Read when: building, running, or deploying Monochrome via Docker or Portainer.
Last verified: 2026-12-22 (nginx configuration and headers. The images were not built).

## Quick Start

Run commands from the repository root pointing at `docker/docker-compose.yml`:

- Production build (`http://localhost:3000` by default): `docker compose -f docker/docker-compose.yml up -d`
- Development server with hot-reload (`http://localhost:5173`): `docker compose -f docker/docker-compose.yml --profile dev up -d`

## Profiles

Docker Compose profiles control which optional services start alongside `monochrome`:

| Command                                                                                | Services Started                                 |
| :------------------------------------------------------------------------------------- | :----------------------------------------------- |
| `docker compose -f docker/docker-compose.yml up -d`                                    | `monochrome`                                     |
| `docker compose -f docker/docker-compose.yml --profile pocketbase up -d`               | `monochrome` and `pocketbase`                    |
| `docker compose -f docker/docker-compose.yml --profile dev up -d`                      | `monochrome` and `monochrome-dev`                |
| `docker compose -f docker/docker-compose.yml --profile dev --profile pocketbase up -d` | `monochrome`, `monochrome-dev`, and `pocketbase` |

## Override File

Docker Compose automatically merges `docker/docker-compose.override.yml` if present next to `docker/docker-compose.yml` (that override file is gitignored and excluded upstream). Use it in forks to attach reverse-proxy labels (such as Traefik routing to `pocketbase` on port `8090`) or extra sidecar containers on `monochrome-network`.

```yaml
# docker/docker-compose.override.yml
services:
    pocketbase:
        labels:
            - traefik.enable=true
            - traefik.http.routers.pocketbase.rule=Host(`pocketbase.example.com`)
            - traefik.http.routers.pocketbase.entrypoints=websecure
            - traefik.http.routers.pocketbase.tls.certresolver=letsencrypt
            - traefik.http.services.pocketbase.loadbalancer.server.port=8090
        networks:
            - proxy-network

networks:
    proxy-network:
        external: true
```

## Configuration

Copy `.env.example` to `.env` for runtime configuration:

- **Better Auth**: defaults to `https://api.monochrome.st`, override via `AUTH_URL`.
- **PocketBase**: defaults to `https://api.monochrome.st`, override via `POCKETBASE_URL` or start the `pocketbase` profile and set `PB_ADMIN_EMAIL` and `PB_ADMIN_PASSWORD` (the Compose definition fails immediately if omitted when `pocketbase` starts).
- **Schema setup**: import [database/pb_schema.json](database/pb_schema.json) when initializing a fresh PocketBase instance.

The production container has no sign-in gate, even with `AUTH_ENABLED=true`. For a private instance, put a reverse proxy with sign-in in front of it.

## Portainer Deployment

1. In Portainer, open **Stacks > Add Stack > Repository** and set the repository URL and branch.
2. Set the compose path to `docker/docker-compose.yml`.
3. Add required environment variables under **Environment variables** (`COMPOSE_PROFILES=pocketbase`, `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD`, plus overrides from `.env.example`). Do not include `dev` in `COMPOSE_PROFILES` on remote Portainer stacks because the `dev` service mounts local source code (`..:/app`).
4. Enable GitOps updates if auto-redeploy on push is needed.

## Common Operations

```bash
# View container logs
docker compose -f docker/docker-compose.yml logs -f
docker compose -f docker/docker-compose.yml logs -f pocketbase

# Rebuild after code changes
docker compose -f docker/docker-compose.yml up -d --build

# Stop all started profiles cleanly
docker compose -f docker/docker-compose.yml --profile pocketbase down

# Stop and delete persisted container volumes (destructive: removes database data)
docker compose -f docker/docker-compose.yml --profile pocketbase down -v

# Backup and restore PocketBase data volume
docker compose -f docker/docker-compose.yml exec pocketbase tar czf - /pb_data > backup.tar.gz
docker compose -f docker/docker-compose.yml exec pocketbase tar xzf - -C / < backup.tar.gz
```

## Container Architecture

- **Production (`docker/Dockerfile`)**: Multi-stage build using `oven/bun:1.3.11-alpine` (`bun install --frozen-lockfile` and `bun run build`) copied into unprivileged `nginx:1.28.3-alpine` (`USER nginx`), configured by [nginx.conf](nginx.conf) on container port `4173` (mapped to host `${MONOCHROME_PORT:-3000}`) with `/health` check. The build also writes `/etc/nginx/security-headers.conf`, whose content security policy matches the built pages and allows the account servers passed as build args, so rebuild the image after changing them. Build args include only public frontend options (`AUTH_ENABLED`, `AUTH_URL`, `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `POCKETBASE_URL`, `SESSION_MAX_AGE`) and exclude secrets such as `AUTH_SECRET`.
- **Development (`docker/Dockerfile.dev`)**: Uses `node:lts-alpine`, mounts the repository root at `/app`, and runs Vite hot-reload on port `5173` (`${MONOCHROME_DEV_PORT:-5173}`).

| File                                 | Purpose                                                | Tracked Upstream |
| :----------------------------------- | :----------------------------------------------------- | :--------------- |
| `docker/docker-compose.yml`          | Service, network, healthcheck, and profile definitions | Yes              |
| `docker/docker-compose.override.yml` | Fork-specific container overrides                      | No               |
| `.env.example`                       | Environment variable template                          | Yes              |
| `.env`                               | Local configuration values                             | No               |
| `docker/Dockerfile`                  | Bun build + Nginx production image                     | Yes              |
| `docker/Dockerfile.dev`              | Node dev hot-reload image                              | Yes              |
| `.dockerignore`                      | Docker build context exclusions                        | Yes              |
