# Backend Sprint-to-Endpoint Map

This is the delivery index for the complete [backend sprint plan](SPRINTS_BACKEND.md)
and the canonical [endpoint contract](../contracts/ENDPOINTS.md). It does not
replace either document and does not change their API shapes.

Feature names refer to the four-layer feature layout in
[the architecture document](../architecture/monorepo-clean-architecture.md).
Implement each route in its feature's presentation layer, use case in
application, rules in domain, and adapters in infrastructure.
All paths are relative to `/api/v1`; `/admin/*` routes are assigned to the
owning feature and sprint below.

## Sprint 1 — Foundation and identity

**B1 features:** platform/shared and auth.

- `GET /health`, `GET /config`
- `POST /auth/register`, `/auth/otp/send`, `/auth/otp/verify`, `/auth/login`,
  `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`,
  `/auth/reset-password`, `/auth/change-password`
- `GET /auth/me`, `PATCH /auth/me`
- Shared response/error envelope, API prefix, JWT/role guards and idempotency
  infrastructure required by later financial endpoints.

**B2 features:** Mock Server, files, users, audit.

- `POST /files/upload-url`, `POST /files/:id/confirm`, `GET /files/:id`
- `GET /admin/users`, `GET /admin/users/:id`,
  `PATCH /admin/users/:id/status`
- Audit capture for contract-marked admin actions and identity alias service.

**Required handoff:** B2 provides `generateAlias(role)` to B1. The Mock Server
must follow the full contract and remain available to client developers.

## Sprint 2 — Verification, memberships and ledger core

**B1 features:** ledger, wallet, payments, settings.

- `GET /wallet`, `GET /wallet/transactions`
- `POST /wallet/topups`, `GET /wallet/topups`,
  `POST /wallet/withdrawals`, `GET /wallet/withdrawals`
- `GET /admin/payments`, `GET /admin/withdrawals`,
  `POST /admin/withdrawals/:id/approve`,
  `/admin/withdrawals/:id/mark-paid`, `/admin/withdrawals/:id/reject`
- `GET /payments/:id`, `POST /payments/webhook/:provider`,
  `GET /invoices`, `GET /invoices/:id`
- `GET /config`, `GET /admin/settings`, `PUT /admin/settings`

**B2 features:** KYC, users/identity protection, memberships, notifications,
devices.

- `POST /kyc`, `GET /kyc/me`, `GET /admin/kyc`, `GET /admin/kyc/:id`,
  `POST /admin/kyc/:id/approve`, `/admin/kyc/:id/reject`
- `GET /memberships/plans`, `POST /memberships/subscribe`,
  `GET /memberships/me`, `POST /memberships/close-request`,
  `GET /admin/membership-closures`,
  `POST /admin/membership-closures/:id/approve`,
  `/admin/membership-closures/:id/reject`,
  `GET/POST/PATCH /admin/membership-plans[/:id]`
- `GET /notifications`, `PATCH /notifications/:id/read`,
  `POST /notifications/read-all`, `GET/PUT /notifications/preferences`
- `POST /devices`, `DELETE /devices/:pushToken`

**Required handoffs:** B1 publishes ledger and wallet ports; B2 publishes
`notify()` and user standing/identity ports. Payment success is confirmed by
the signed webhook, never by the client redirect.

## Sprint 3 — Investors, treasury, FX and catalog

**B1 features:** investments, treasury, fx.

- `POST /investments`, `GET /investments`, `GET /investments/:id`
- `GET /investor/dashboard`, `GET /investor/statement`,
  `GET /admin/investments`
- `GET /admin/treasury`, `POST /admin/treasury/adjustments`
- `GET /fx/rate`, `GET /admin/fx/rates`, `POST /admin/fx/refresh`,
  `PUT /admin/fx/override`

**B2 features:** categories, price-policies, listings.

- `GET /categories`, `POST/PATCH /admin/categories[/:id]`
- `GET /price-policies`, `PUT /admin/price-policies/:categoryId`
- `POST /listings`, `GET /listings`, `GET /listings/mine`,
  `GET /listings/:id`, `PATCH /listings/:id`,
  `PATCH /listings/:id/status`, `DELETE /listings/:id`,
  `POST /listings/:id/promote`
- `GET /admin/listings`, `POST /admin/listings/:id/approve`,
  `/admin/listings/:id/reject`

**Required handoffs:** catalog applies approval, price, membership, milk, and
public-identity rules. FX is reference-only and does not alter wallet balances.

## Sprint 4 — Cash orders, escrow, credit quote and contract initiation

**B1 features:** credit, escrow, contracts, platform revenue.

- `GET /credit/limit`, `POST /credit/quote`
- `POST /contracts`, `GET /contracts`, `GET /contracts/:id`,
  `POST /contracts/:id/sign-otp`, `POST /contracts/:id/sign`
- Publish `escrow.hold`, `escrow.release`, and `escrow.refund` ports for B2.

**B2 feature:** orders.

- `POST /orders`, `GET /orders`, `GET /orders/:id`
- `POST /orders/:id/accept`, `/orders/:id/reject`, `/orders/:id/pay`,
  `/orders/:id/deliver`, `/orders/:id/confirm-delivery`,
  `/orders/:id/cancel`

**Required handoff:** B2 calls escrow through B1's application port; no direct
ledger or database access. Implement order transitions and the three recorded
buyer/seller/payment confirmations from the contract.

## Sprint 5 — Credit financing, allocation and repayment

**B1 features:** contracts, installments, investment allocation and financing.

- `GET /contracts/:id/installments`
- `POST /installments/:id/pay`, `POST /contracts/:id/settle`
- `GET /admin/contracts`, `GET /admin/contracts/:id`,
  `POST /admin/contracts/:id/mark-default`,
  `PATCH /admin/contracts/:id/legal-case`
- Financing on contract signature, investor allocation, repayment schedule,
  overdue processing, and contract/installment events.

**B2 features:** orders and notifications.

- Credit-order integration using the Sprint 4 `/orders*` routes and
  `contract.signed`, `order.completed`, and contract-expiry events.
- Complete notification templates and the contract-sign expiry behavior.

## Sprint 6 — Investor rounds, defaults, disputes and penalties

**B1 features:** investments, treasury, wallet/withdrawal rules, contracts.

- Round settlement, investment maturity/withdrawal rules, reserve coverage,
  and the Sprint 5 `POST /admin/contracts/:id/mark-default` workflow.
- `GET /admin/treasury` includes calculated reserve information.

**B2 features:** disputes, penalties.

- `POST /disputes`, `GET /disputes`, `GET /disputes/:id`,
  `POST /disputes/:id/messages`
- `GET /admin/disputes`, `GET /admin/disputes/:id`,
  `POST /admin/disputes/:id/messages`,
  `POST /admin/disputes/:id/resolve`
- `GET /penalties/me`, `GET /admin/penalties`,
  `POST /admin/penalties`, `POST /admin/penalties/:id/revoke`

**Required handoff:** disputes freeze/release escrow by the agreed event/port;
penalties expose the effective credit limit to B1 without direct persistence
coupling.

## Sprint 7 — Reports, revenue and admin operations

**B1 features:** reports, ledger, revenue, memberships integration.

- `GET /admin/reports/portfolio`, `GET /admin/reports/revenue`
- `GET /investor/statement` CSV/export completion
- `GET /admin/ledger/entries`, `GET /admin/ledger/integrity`
- Revenue recognition for memberships and other configured sources.

**B2 features:** reports, audit, users, listings/memberships, notifications,
admin orders/disputes.

- `GET /admin/reports/summary`, `GET /admin/reports/marketplace`
- `GET /admin/audit-logs`, `GET /admin/orders/:id/parties`,
  `GET /admin/orders`
- `POST /memberships/renew`, membership-expiry job, promotion completion
- `POST /admin/notifications/broadcast`
- Admin membership closure workflows and admin dispute views/messages.

## Sprint 8 — Security and abuse hardening

This sprint adds cross-cutting enforcement and tests; it does not add routes to
the contract.

- **B1:** race-condition tests for financial routes; rate limiting; complete
  idempotency coverage of every marked POST; secrets and sensitive-field
  encryption.
- **B2:** identity-leak contract test across all non-admin responses; file
  ownership/type/size access tests; abuse signals; backup/restore and retention.
- Validate every route introduced in Sprints 1–7 against the exact contract.

## Sprint 9 — Quality, deployment and pilot

This sprint completes and verifies routes already defined; it does not change
the API contract.

- **B1:** end-to-end investor-to-repayment and default flows, query/index
  performance, pagination, migrated work.
- **B2:** deployment, scheduled jobs, monitoring, demo seeds, support/runbook,
  Mock Server parity, release checklist.
- Run the full endpoint contract suite against the staging API before pilot.

## Cross-sprint acceptance checks

- Every route in the contract is assigned above. Before a sprint closes, compare
  the contract route list with implemented controller routes to detect omissions.
- Test success and declared error envelopes, role/ownership checks, and
  pagination where applicable.
- For every money-marked POST, test replay of the same key and conflict on
  changed request data. Test concurrent balance/stock/financing operations.
- Test that non-admin responses never expose another user's `fullName`, `phone`,
  `email`, or `nationalId`; test that admin identity disclosure is audited.
- Keep business-value settings unresolved until authorized values are approved;
  operations depending on null settings fail explicitly as specified.
