# Infrastructure

## Local database

Two options:

### Docker

```bash
docker compose -f infra/docker-compose.yml up -d
```

### Embedded (no Docker, Windows/macOS/Linux)

```bash
npm run db:start -w @paper-free/api
```

This uses the `embedded-postgres` package, copies a local PostgreSQL binary to the OS temp folder,
keeps data there, and listens on port 5432. Leave it running in its own terminal.
It is primarily tested on Windows; on macOS/Linux, Docker is the simpler option.

## Cloud

- API + PostgreSQL on Railway.
- Object storage on Cloudflare R2.
- Admin SPA on Cloudflare Pages or Vercel.
- Mobile builds with EAS.
