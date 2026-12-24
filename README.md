# 3LAF PRO

Monorepo plan for the 3LAF PRO platform. This repository currently contains
architecture and delivery documentation only; application code has not been
generated.

## Applications

| Path | Responsibility | Status |
|---|---|---|
| `apps/api` | NestJS backend; feature-first Clean Architecture with four layers | Planned |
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
