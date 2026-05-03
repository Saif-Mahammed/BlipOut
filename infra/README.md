# Infrastructure

`infra/` contains the VPS-oriented backend deployment layout for BlipOut.

## Stack

- `api`: production Express backend container
- `redis`: cache, rate-limit, and queue base
- `auth-placeholder`: reserved reverse-proxy target for a future self-hosted auth service
- `caddy`: reverse proxy / TLS entrypoint

## Usage

Production:

```bash
cd infra
cp env/api.production.env.example env/api.production.env
docker compose up -d --build
```

Development:

```bash
cd infra
cp env/api.development.env.example env/api.development.env
docker compose -f docker-compose.dev.yml up --build
```

## Notes

- Keep `ENABLE_DEV_AUTH_BYPASS=false` in VPS production.
- `AUTH_PROVIDER` defaults to `local`; production auth is backend-issued JWT from the VPS.
- Redis is now part of the required runtime for cache, rate limiting, and queue primitives.
