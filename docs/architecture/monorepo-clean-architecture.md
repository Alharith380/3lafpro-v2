# Monorepo and Backend Clean Architecture

## Scope

This document prepares the project structure without generating implementation
code. The web and mobile applications remain empty. The backend structure below
is the agreed destination for implementation; each endpoint must be implemented
against [the API contract](../contracts/ENDPOINTS.md).

## Monorepo layout

```text
3lafpro-v2/
├── apps/
│   ├── api/                         # NestJS API, jobs and webhooks
│   ├── web/                         # Next.js admin UI; intentionally empty
│   └── mobile/                      # React Native client; intentionally empty
├── packages/
│   └── contracts/                   # Shared API types/schemas; no business logic
├── docs/
│   ├── architecture/
│   ├── contracts/
│   └── planning/
└── README.md
```

Keep the package manager, task runner, ORM, and deployment provider as explicit
Sprint 1 decisions; none is silently selected by this structure. The endpoint
contract currently identifies PostgreSQL and leaves Prisma versus TypeORM open.

## Backend layout: feature first, four layers

```text
apps/api/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── bootstrap/                    # HTTP setup and API version prefix
│   ├── shared/
│   │   ├── presentation/             # response envelope, guards, filters, pipes
│   │   ├── application/              # shared application-level interfaces
│   │   ├── domain/                   # framework-free shared primitives only
│   │   └── infrastructure/           # shared adapters and technical providers
│   ├── features/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── files/
│   │   ├── kyc/
│   │   ├── memberships/
│   │   ├── wallet/
│   │   ├── ledger/
│   │   ├── payments/
│   │   ├── investments/
│   │   ├── treasury/
│   │   ├── fx/
│   │   ├── categories/
│   │   ├── price-policies/
│   │   ├── listings/
│   │   ├── orders/
│   │   ├── credit/
│   │   ├── contracts/
│   │   ├── installments/
│   │   ├── disputes/
│   │   ├── penalties/
│   │   ├── notifications/
│   │   ├── devices/
│   │   ├── audit/
│   │   ├── settings/
│   │   └── reports/
│   └── infrastructure/               # composition root, database, jobs, outbox
└── test/
```

Every feature owns its HTTP endpoints and its implementation in these four
subdirectories. Create files only when implementing the feature; the examples
below define their roles, not prewritten code.

```text
features/<feature>/
├── presentation/
│   ├── http/                          # NestJS controllers and request DTOs
│   ├── presenters/                    # map application results to contract data
│   └── <feature>.presentation.module.ts
├── application/
│   ├── commands/                      # state-changing use cases
│   ├── queries/                       # read use cases
│   ├── ports/                         # repository/provider interfaces
│   └── <feature>.application.module.ts
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── policies/
│   ├── events/
│   └── errors/
└── infrastructure/
    ├── persistence/                   # ORM models and repository adapters
    ├── providers/                     # external service adapters
    ├── jobs/                          # scheduled work owned by this feature
    └── <feature>.infrastructure.module.ts
```

Examples of endpoint-oriented files when implementation begins:

- `presentation/http/auth.controller.ts` maps `/auth/*` requests to use cases.
- `application/commands/register-user.use-case.ts` coordinates registration.
- `domain/entities/user.ts` holds framework-independent identity behavior.
- `infrastructure/persistence/user.repository.ts` implements the domain port.

Use the corresponding feature names and operation names from the endpoint
contract. Do not create one controller or service containing the entire API.

## Design goals: reuse, extension and safe change

- **Reuse at the right boundary:** keep reusable technical adapters and genuinely
  shared policies in shared modules. Keep feature-specific rules inside their
  owning feature. Extract a shared abstraction only when there is a real second
  use or a stable cross-feature contract; avoid speculative frameworks.
- **Extend without rewriting consumers:** depend on application ports for
  persistence and external services. Add or replace an adapter behind its port
  without leaking ORM or provider details into use cases, domain rules, or API
  clients.
- **Make changes local:** each feature owns its use cases, rules, persistence
  adapters, and endpoints. Cross-feature dependencies must be explicit ports or
  contract events, not imports of internal implementation details.
- **Protect existing behavior:** cover domain rules and use cases with focused
  tests, and verify endpoint request/response/error contracts with API tests.
  Treat schema changes as migrations and prefer additive, backward-compatible
  changes; coordinate any breaking API change with every client and update the
  contract before implementation.
- **Separate responsibilities:** controllers handle HTTP translation,
  application use cases coordinate a single user-visible operation, domain
  objects/policies enforce business rules, and infrastructure handles databases,
  queues, files, and external providers.
- **Keep the design proportionate:** do not introduce layers, shared helpers, or
  abstractions that have no concrete responsibility. The four layers are
  boundaries for change, not a requirement to create a class for every file.

## Dependency rules

1. `presentation -> application -> domain`. The domain imports no NestJS,
   database, network, or framework packages.
2. Infrastructure implements ports defined by the application/domain and is
   attached through NestJS dependency injection at the composition boundary.
3. A feature must not import another feature's ORM entities or infrastructure
   repositories. Cross-feature access uses a published application port or the
   agreed internal interface in section 6 of the endpoint contract.
4. Use the contract's internal event names for asynchronous cross-feature
   workflows. Persist events through an Outbox so committed work is not lost.
5. Shared code is for genuinely cross-cutting concerns, not a place to move
   feature business rules.
6. HTTP controllers validate and translate requests; use cases enforce
   authorization-relevant business preconditions and call domain policies.
   Response presenters must follow the contract exactly.

## Mapping endpoint groups to backend features

| Contract group | Feature owner | Main responsibility |
|---|---|---|
| `/health`, `/config`, `/admin/settings` | shared, settings | Health and platform configuration |
| `/auth/*` | auth | Registration, OTP, login, tokens, profile |
| `/files/*` | files | Upload authorization, confirmation, signed reads |
| `/kyc/*`, `/admin/kyc/*` | kyc | Submission and admin review |
| `/memberships/*`, `/admin/membership-*` | memberships | Plans, subscribe/renew, closure |
| `/wallet/*`, `/admin/withdrawals/*` | wallet | Balances and withdrawal requests |
| `/payments/*`, `/invoices*` | payments | Payment provider, webhook, receipts |
| `/investments*`, `/investor/*` | investments | Investor portfolio, rounds and statements |
| `/admin/treasury*`, `/admin/ledger/*` | treasury, ledger | Treasury views, entries and integrity |
| `/fx/*`, `/admin/fx/*` | fx | Rate providers, history and overrides |
| `/categories*`, `/price-policies*` | categories, price-policies | Catalog configuration |
| `/listings*`, `/admin/listings*` | listings | Offers, approval, stock and promotion |
| `/orders*`, `/admin/orders*` | orders | Order lifecycle and party access |
| `/credit/*`, `/contracts*`, `/installments/*` | credit, contracts, installments | Quotes, financing, signatures and repayment |
| `/disputes*`, `/admin/disputes*` | disputes | Cases, messages, evidence and resolution |
| `/penalties*`, `/admin/penalties*` | penalties | Standing, enforcement and revocation |
| `/notifications*`, `/devices*` | notifications, devices | Preferences, delivery and push tokens |
| `/admin/users*`, `/admin/audit-logs*` | users, audit | Administration and sensitive-access records |
| `/admin/reports/*` | reports | Marketplace, portfolio and revenue reporting |

For exact methods, roles, payloads, success data, and error codes, the endpoint
contract takes precedence over this summary.

## Non-negotiable implementation boundaries

- Money is integer SYP (`BIGINT` in persistence); calculations and rounding occur
  on the server.
- Every balance movement is represented by balanced, immutable ledger entries
  in the same database transaction as the operation that caused it. Never
  update a balance directly.
- Enforce `Idempotency-Key` on each POST marked with the money symbol in the
  contract; reject key reuse with a different request.
- Return only `PublicParty` for another user's identity outside admin endpoints.
  Record every admin identity disclosure in the audit log.
- Validate role, ownership, state transitions, and membership/KYC requirements
  on the server. Do not trust UI restrictions.
- Keep provider credentials in backend environment configuration. The mock and
  staging payment/FX providers must not be mistaken for production providers.
- Keep decision-dependent settings unset until approved. Do not hard-code
  investment yields, commissions, limits, or legal assumptions.

## Client boundaries

`apps/web` and `apps/mobile` are owned by the technical frontend lead and are
intentionally not scaffolded here. This plan adds no files or structure inside
those directories. Their organization and implementation are up to that lead.
When client work is authorized, they consume the API contract, render server
state, and send user actions to the backend. They must not calculate money,
approve listings, determine credit eligibility, or independently advance an
order/contract state.

`packages/contracts` may hold generated or shared transport types after the
contract-to-code generation approach is selected. It must not contain domain
entities or executable business rules.
