# 3LAF PRO

Monorepo for the 3LAF PRO platform. Architecture and delivery documentation live
in `docs/`; the NestJS API (Sprint 1, tickets 1.1–1.4) lives in `apps/api`.

## Applications

| Path | Responsibility | Status |
|---|---|---|
| `apps/api` | NestJS backend; feature-first Clean Architecture with four layers | Sprint 1.4: foundation, security, auth, Staging & CI |
| `apps/web` | Next.js administration interface | No files or structure added; frontend lead owns it |
| `apps/mobile` | React Native application | No files or structure added; frontend lead owns it |
| `packages/contracts` | Shared API contract/types for clients, derived from the endpoint contract | Planned |

The backend is the only owner of business rules, permissions, money calculations,
and state transitions. Web and mobile are API clients and must not reproduce
business logic.

## Project documents

- [Endpoint contract](docs/contracts/ENDPOINTS.md) is the source of truth for routes,
  payloads, response envelopes, errors, events, and business rules.
- [Backend sprint plan](docs/planning/SPRINTS_BACKEND.md) contains the supplied
  nine-sprint work breakdown.
- [Architecture and file layout](docs/architecture/monorepo-clean-architecture.md)
  defines the proposed monorepo, backend layers, and ownership boundaries.
- [Sprint-to-endpoint map](docs/planning/sprint-endpoint-map.md) maps endpoint
  groups to backend features and their planned sprints.

Do not change the endpoint contract implicitly. Record proposed contract changes
in that document and obtain agreement from the API consumers before implementation.

## Local development

```bash
cp .env.example .env
# set JWT_ACCESS_SECRET to at least 32 random characters
docker compose up -d --build
```

The API is served at `http://localhost:3000/api/v1` (health: `/api/v1/health`,
Swagger: `/api/v1/docs`). The container entrypoint applies Prisma migrations
(`prisma migrate deploy`) before starting the API.

## Staging

```bash
cp .env.staging.example .env.staging
# fill in POSTGRES_PASSWORD, CORS_ORIGIN and a strong JWT_ACCESS_SECRET (>= 32 chars)
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build
```

`NODE_ENV=staging` enables strict environment validation (explicit `CORS_ORIGIN`,
strong `JWT_ACCESS_SECRET`) while keeping `OTP_FIXED_CODE=123456` as agreed for
Mock/Staging. PostgreSQL is not published outside the Compose network.

Pushing to the `staging` branch publishes the Docker image to GHCR
(`ghcr.io/<owner>/<repo>/api:staging`). On the Staging host, set
`API_IMAGE=ghcr.io/<owner>/<repo>/api:staging` in `.env.staging` and run
`docker compose --env-file .env.staging -f docker-compose.staging.yml pull && ... up -d`.

## CI

`.github/workflows/ci.yml` runs on every push and pull request:
API `npm ci`, Prisma generate, TypeScript build, Jest tests, a PostgreSQL
migration + `/api/v1/health` smoke check, and a Docker image build.
