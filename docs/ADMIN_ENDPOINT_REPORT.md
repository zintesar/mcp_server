# Admin Service Endpoint Analysis Report (`ADMIN_ENDPOINT_REPORT.md`)

**Target Repository:** `NEC-Digital-Bank-Admin-Service`  
**Mode:** Static source analysis only (no service execution, no endpoint calls, no database connections, no `.env*`/secret inspection).

---

## 1. Summary Table

| Tool | Endpoint | Verdict | Confidence |
|---|---|---|---|
| `list_partners` | `GET /necdbweb/payout-connectors` (primary)<br>`GET /necdbweb/banking-providers/meta`, `GET /necdbweb/banking-providers/routes` (banking providers) | `needs filtering` | High |
| `get_partner_status` | `GET /necdbweb/payout-connectors/:id` + `GET /necdbweb/payout-connectors/:id/cache-status`<br>`GET /necdbweb/banking-providers/stats` | `needs filtering` | High |
| `get_service_health` | None (`GET /necdbweb` is static `'Hello World!'`) | `none` | High |
| `get_sanitised_logs` | `GET /necdbweb/gateway-logs` (primary)<br>`GET /necdbweb/banking-providers/api-logs` (Roots only) | `needs filtering` | High |

---

## 2. Application Bootstrap, Versioning, Swagger & Response Envelope

- **Global route prefix:** `'necdbweb'` via `app.setGlobalPrefix('necdbweb')` (`src/main.ts:17`).
- **Versioning:** Not found (no `enableVersioning` or `@Version` calls in `src/`).
- **Port setting:** `process.env.PORT || 3000` (`src/main.ts:29`).
- **Swagger setup:** Not found (no `SwaggerModule` or `DocumentBuilder` in `src/`).
- **Global response wrapper:** All controller return values are wrapped by `TransformInterceptor` (`src/helpers/interceptor.ts:95-108`, registered via `APP_INTERCEPTOR` at `src/helpers/interceptor.ts:175-178`) using `OK(data, 200, message, req)` (`src/helpers/responseHelper.ts:6-16`):
  ```json
  {
    "issuccess": true,
    "statusCode": 200,
    "payload": "<controller_return_value>",
    "message": "Ok"
  }
  ```
- **Global audit interceptor:** `AuditInterceptor` (`src/helpers/interceptor.ts:171-174`) skips `GET` requests (`if (method !== 'GET')` at `src/middleware/audit.interceptor.ts:183,199`), so `GET` calls do not write to `admin_activity_logs`.

---

## 3. Authentication & Token Acquisition

### Programmatic MCP Token Endpoint (Recommended for MCP)
- **Route:** `POST /necdbweb/auth/mcp-token` (`src/modules/auth/auth.controller.ts:70-79`).
- **Guards:** None (`TurnstileGuard` is not applied to `mcp-token`, unlike `login` at `src/modules/auth/auth.controller.ts:21-25`).
- **Request fields:**
  - `username` (string, required — matches `username` or `email` in `AdminUserModel`, `src/modules/auth/auth.service.ts:192-196`)
  - `password` (string, required, `src/modules/auth/auth.service.ts:187-189`)
  - `validity_days` or `validityDays` (integer `1..365`, optional; defaults to `Number(process.env.MCP_TOKEN_VALIDITY_DAYS) || 90`, `src/modules/auth/auth.controller.ts:77`, `src/modules/auth/auth.service.ts:732-737`)
- **Response fields** (`src/modules/auth/auth.service.ts:761-776`, wrapped in `OK(...)`): `status`, `token_type` (`'Bearer'`), `access_token`, `token`, `expires_in_seconds`, `expires_in_days`, `expires_at`, `user` (`id`, `username`, `fullname`, `email`, `roleid`).
- **Lifetime:** `1` to `365` days (`expiresIn: "${days}d"`, `src/modules/auth/auth.service.ts:750`), stored in Redis at `session:admin:mcp:${user.id}:${sessionId}` with matching TTL (`src/modules/auth/auth.service.ts:754`).
- **Revocation:**
  - `POST /necdbweb/auth/logout` with `Authorization: Bearer <token>` (`src/modules/auth/auth.controller.ts:81-88`) deletes `session:admin:mcp:${userId}:${sessionId}` in Redis (`src/modules/auth/auth.service.ts:779-793`).
  - Account deactivation sets `revoked:admin:${uId}` in Redis, which `JwtStrategy.validate` checks on every request (`src/middleware/guards/jwt.strategy.ts:28-31`).
- **Lockout rules:** `validateAdminCredentials` (`src/modules/auth/auth.service.ts:186-250`) increments `failed_login_attempts` on wrong password; at **3 failed attempts**, `user.status` is set to `2` (permanently locked) (`src/modules/auth/auth.service.ts:231-243`). Accounts with `status !== 1` or pending/rejected Maker-Checker `approval_status` are rejected (`src/modules/auth/auth.service.ts:203-227`).
- **What the token can access:** `JwtStrategy.validate` (`src/middleware/guards/jwt.strategy.ts:19-56`) accepts `token_type: 'mcp'` identically to web admin JWTs and returns `{ ...payload, userId: payload.sub, username: payload.username }`. **It grants access to every `JwtAuthGuard`-protected endpoint in the Admin Service** (reads and writes), because controllers do not enforce role/permission checks on most endpoints.

*(Note: Interactive `POST /necdbweb/auth/login` requires `TurnstileGuard` and triggers email OTP verification via `POST /necdbweb/auth/login-verify-otp`, `src/modules/auth/auth.controller.ts:21-33`.)*

---

## 4. Complete GET Route Inventory

All paths are prefixed with `/necdbweb` (`src/main.ts:17`).

| Controller | Method & Full Path | Guard | Source |
|---|---|---|---|
| `AppController` | `GET /necdbweb` | None | `src/app.controller.ts:4,8` |
| `AccountingController` | `GET /necdbweb/accounting/coa` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:18-19,28` |
| `AccountingController` | `GET /necdbweb/accounting/mappings` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:43` |
| `AccountingController` | `GET /necdbweb/accounting/general-ledger` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:59` |
| `AccountingController` | `GET /necdbweb/accounting/journals` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:64` |
| `AccountingController` | `GET /necdbweb/accounting/reports/trial-balance` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:89` |
| `AccountingController` | `GET /necdbweb/accounting/reports/profit-loss` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:94` |
| `AccountingController` | `GET /necdbweb/accounting/reports/balance-sheet` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:99` |
| `AccountingController` | `GET /necdbweb/accounting/reports/tax-summary` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:104` |
| `AccountingController` | `GET /necdbweb/accounting/reconciliation` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:110` |
| `AccountingController` | `GET /necdbweb/accounting/vendor-bills` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:115` |
| `AccountingController` | `GET /necdbweb/accounting/periods` | `JwtAuthGuard` | `src/modules/accounting/accounting.controller.ts:134` |
| `AuditLogsController` | `GET /necdbweb/audit-logs/list` | `JwtAuthGuard` | `src/modules/audit-logs/audit-logs.controller.ts:5-6,10` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/meta` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:21-22,26` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/stats` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:31` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/routes` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:37` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/entity-mappings` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:66` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/entity-mappings/:id` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:71` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/webhook-events` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:77` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/webhook-events/:id` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:82` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/api-logs` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:88` |
| `BankingProvidersController` | `GET /necdbweb/banking-providers/api-logs/:id` | `JwtAuthGuard` | `src/modules/banking-providers/banking-providers.controller.ts:93` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/sections` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:5-6,11` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/fields` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:24` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/overrides` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:37` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/options/:field_id` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:48` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/threshold-rules` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:63` |
| `BusinessSetupController` | `GET /necdbweb/business-setup/risk-rules` | `JwtAuthGuard` | `src/modules/business-setup/business-setup.controller.ts:79` |
| `ChargesController` | `GET /necdbweb/charges/list` | `JwtAuthGuard` | `src/modules/charges/charges.controller.ts:5-6,10` |
| `CommissionsController` | `GET /necdbweb/commissions/list` | `JwtAuthGuard` | `src/modules/commissions/commissions.controller.ts:5-6,10` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/list` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:5,9-10` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/lookups` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:15-16` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/document-types` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:21-22` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/questionnaires` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:52-53` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/questionnaires/all` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:58-59` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/currencies-by-country/:countryId` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:88-89` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/submissions` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:95-96` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/submissions/:id` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:101-102` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/customer/:customerId/documents` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:107-108` |
| `ComplianceVolumeRulesController` | `GET /necdbweb/compliance-volume-rules/:id` | `JwtAuthGuard` | `src/modules/compliance-volume-rules/compliance-volume-rules.controller.ts:123-124` |
| `CountriesController` | `GET /necdbweb/countries/list` | `JwtAuthGuard` | `src/modules/countries/countries.controller.ts:23-24,28` |
| `CountriesController` | `GET /necdbweb/countries/:id/onboarding-fields` | `JwtAuthGuard` | `src/modules/countries/countries.controller.ts:97` |
| `CountriesController` | `GET /necdbweb/countries/onboarding-fields/by-code/:code` | `JwtAuthGuard` | `src/modules/countries/countries.controller.ts:120` |
| `CurrenciesController` | `GET /necdbweb/currencies/list` | `JwtAuthGuard` | `src/modules/currencies/currencies.controller.ts:23-24,28` |
| `CurrenciesController` | `GET /necdbweb/currencies/details/:id` | `JwtAuthGuard` | `src/modules/currencies/currencies.controller.ts:33` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/policies` | Unverified on controller (check file) | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:5,13` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/policies/active` | Unverified on controller | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:18` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/customer/:customerId` | Unverified on controller | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:35` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/customer/:customerId/history` | Unverified on controller | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:41` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/profiles` | Unverified on controller | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:68` |
| `CustomerRiskAssessmentController` | `GET /necdbweb/compliance/cra/overview-stats` | Unverified on controller | `src/modules/customer-risk-assessment/customer-risk-assessment.controller.ts:74` |
| `DeliveryMethodsController` | `GET /necdbweb/delivery-methods/list` | None on method (guard on PUT only) | `src/modules/delivery-methods/delivery-methods.controller.ts:5,10,15` |
| `EndUsersController` | `GET /necdbweb/end-users/counts` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:6-7,11` |
| `EndUsersController` | `GET /necdbweb/end-users/otps/:email` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:26` |
| `EndUsersController` | `GET /necdbweb/end-users/:userId/profile` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:62` |
| `EndUsersController` | `GET /necdbweb/end-users/:userId/activity-logs/summary` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:67` |
| `EndUsersController` | `GET /necdbweb/end-users/:userId/activity-logs/export` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:72` |
| `EndUsersController` | `GET /necdbweb/end-users/:userId/activity-logs` | `JwtAuthGuard` | `src/modules/end-users/end-users.controller.ts:84` |
| `ExchangeRatesController` | `GET /necdbweb/exchange-rates/list` | `JwtAuthGuard` | `src/modules/exchange-rates/exchange-rates.controller.ts:5-6,10` |
| `GatewayLogsController` | `GET /necdbweb/gateway-logs/meta` | `JwtAuthGuard` | `src/modules/gateway-logs/gateway-logs.controller.ts:11-12,16` |
| `GatewayLogsController` | `GET /necdbweb/gateway-logs/stats` | `JwtAuthGuard` | `src/modules/gateway-logs/gateway-logs.controller.ts:21` |
| `GatewayLogsController` | `GET /necdbweb/gateway-logs` | `JwtAuthGuard` | `src/modules/gateway-logs/gateway-logs.controller.ts:26` |
| `GatewayLogsController` | `GET /necdbweb/gateway-logs/:id` | `JwtAuthGuard` | `src/modules/gateway-logs/gateway-logs.controller.ts:31` |
| `IncomeSourcesController` | `GET /necdbweb/income-sources/list` | None on method (guard on POST/PUT/DELETE) | `src/modules/income-sources/income-sources.controller.ts:5,10,15` |
| `KeywordsController` | `GET /necdbweb/keywords/list` | `JwtAuthGuard` | `src/modules/keywords/keywords.controller.ts:5-6,10` |
| `PaymentMethodController` | `GET /necdbweb/payment-methods/list` | None on method | `src/modules/payment-method/payment-method.controller.ts:26,30` |
| `PaymentMethodController` | `GET /necdbweb/payment-methods/:id` | None on method | `src/modules/payment-method/payment-method.controller.ts:35` |
| `PayoutController` | `GET /necdbweb/payout/delivery-methods` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:8-9,13` |
| `PayoutController` | `GET /necdbweb/payout/methods/:country_id` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:18` |
| `PayoutController` | `GET /necdbweb/payout/channels/:cdm_map_id` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:24` |
| `PayoutController` | `GET /necdbweb/payout/currency-methods/:sender_country_id/:sender_currency_id/:country_id/:currency_id` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:43` |
| `PayoutController` | `GET /necdbweb/payout/rate-matrix/:cdmm_id` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:181` |
| `PayoutController` | `GET /necdbweb/payout/channels/:id/branches` | `JwtAuthGuard` | `src/modules/payout/payout.controller.ts:215` |
| `PayoutConnectorsController` | `GET /necdbweb/payout-connectors` | `JwtAuthGuard` | `src/modules/payout-connectors/payout-connectors.controller.ts:5-6,10` |
| `PayoutConnectorsController` | `GET /necdbweb/payout-connectors/:id` | `JwtAuthGuard` | `src/modules/payout-connectors/payout-connectors.controller.ts:15` |
| `PayoutConnectorsController` | `GET /necdbweb/payout-connectors/:id/credentials` | `JwtAuthGuard` | `src/modules/payout-connectors/payout-connectors.controller.ts:68` |
| `PayoutConnectorsController` | `GET /necdbweb/payout-connectors/:id/cache-status` | `JwtAuthGuard` | `src/modules/payout-connectors/payout-connectors.controller.ts:97` |
| `PayoutReleaseController` | `GET /necdbweb/payout-release/:id/preview` | `JwtAuthGuard` | `src/modules/payout-release/payout-release.controller.ts:5-6,41` |
| `PayoutReleaseController` | `GET /necdbweb/payout-release/:id` | `JwtAuthGuard` | `src/modules/payout-release/payout-release.controller.ts:55` |
| `PayoutReleaseController` | `GET /necdbweb/payout-release/:id/logs` | `JwtAuthGuard` | `src/modules/payout-release/payout-release.controller.ts:60` |
| `PurposesController` | `GET /necdbweb/purposes/list` | None on method | `src/modules/purposes/purposes.controller.ts:8,13` |
| `ReceiptTemplatesController` | `GET /necdbweb/receipt-templates/meta` | `JwtAuthGuard` | `src/modules/receipt-templates/receipt-templates.controller.ts:5-6,10` |
| `ReceiptTemplatesController` | `GET /necdbweb/receipt-templates` | `JwtAuthGuard` | `src/modules/receipt-templates/receipt-templates.controller.ts:15` |
| `ReceiptTemplatesController` | `GET /necdbweb/receipt-templates/:id/versions` | `JwtAuthGuard` | `src/modules/receipt-templates/receipt-templates.controller.ts:20` |
| `ReceiptTemplatesController` | `GET /necdbweb/receipt-templates/:id` | `JwtAuthGuard` | `src/modules/receipt-templates/receipt-templates.controller.ts:25` |
| `ReceiptsController` | `GET /necdbweb/receipts/transaction/:transactionId` | `JwtAuthGuard` | `src/modules/receipt-templates/receipt-templates.controller.ts:61-62,66` |
| `ReferralsController` | `GET /necdbweb/referrals/programs` | `JwtAuthGuard` | `src/modules/referrals/referrals.controller.ts:17-18,22` |
| `ReferralsController` | `GET /necdbweb/referrals/list` | `JwtAuthGuard` | `src/modules/referrals/referrals.controller.ts:46` |
| `ReferralsController` | `GET /necdbweb/referrals/analytics` | `JwtAuthGuard` | `src/modules/referrals/referrals.controller.ts:71` |
| `RelationshipsController` | `GET /necdbweb/relationships/list` | None on method | `src/modules/relationships/relationships.controller.ts:5,10,15` |
| `RemittanceController` | `GET /necdbweb/remittance/country-map/list` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:6-7,12` |
| `RemittanceController` | `GET /necdbweb/remittance/beneficiary-blacklist/list` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:45` |
| `RemittanceController` | `GET /necdbweb/remittance/risk-levels/list` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:62` |
| `RemittanceController` | `GET /necdbweb/remittance/risk-criteria/list` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:90` |
| `RemittanceController` | `GET /necdbweb/remittance/beneficiaries/stats` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:137` |
| `RemittanceController` | `GET /necdbweb/remittance/beneficiaries/search-users` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:142` |
| `RemittanceController` | `GET /necdbweb/remittance/beneficiaries/user/:userId` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:147` |
| `RemittanceController` | `GET /necdbweb/remittance/beneficiaries/list` | `JwtAuthGuard` | `src/modules/remittance/remittance.controller.ts:152` |
| `RolesController` | `GET /necdbweb/roles/menus` | `JwtAuthGuard` | `src/modules/roles/roles.controller.ts:6-7,11` |
| `RolesController` | `GET /necdbweb/roles` | `JwtAuthGuard` | `src/modules/roles/roles.controller.ts:16` |
| `RolesController` | `GET /necdbweb/roles/:id` | `JwtAuthGuard` | `src/modules/roles/roles.controller.ts:22` |
| `SanctionsController` | `GET /necdbweb/compliance/sanctions/stats` | `JwtAuthGuard` | `src/modules/sanctions/sanctions.controller.ts:15-16,46` |
| `SanctionsController` | `GET /necdbweb/compliance/sanctions/screenings` | `JwtAuthGuard` | `src/modules/sanctions/sanctions.controller.ts:51` |
| `SanctionsController` | `GET /necdbweb/compliance/sanctions/screenings/:id` | `JwtAuthGuard` | `src/modules/sanctions/sanctions.controller.ts:56` |
| `SupportController` | `GET /necdbweb/support/stats` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:31-32,36` |
| `SupportController` | `GET /necdbweb/support/agents` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:41` |
| `SupportController` | `GET /necdbweb/support/customers/search` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:46` |
| `SupportController` | `GET /necdbweb/support/customer/:customerId/tickets` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:51` |
| `SupportController` | `GET /necdbweb/support/tickets` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:56` |
| `SupportController` | `GET /necdbweb/support/tickets/:id` | `JwtAuthGuard` | `src/modules/support/support.controller.ts:91` |
| `TransactionsController` | `GET /necdbweb/transactions/list` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:16-17,29` |
| `TransactionsController` | `GET /necdbweb/transactions/stats` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:34` |
| `TransactionsController` | `GET /necdbweb/transactions/:id` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:39` |
| `ReportTransactionsController` | `GET /necdbweb/report/transactions/stats` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:72-73,86` |
| `ReportTransactionsController` | `GET /necdbweb/report/transactions/:id` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:91` |
| `ReportTransactionsController` | `GET /necdbweb/report/transactions/:id/payout-preview` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:113` |
| `ReportTransactionsController` | `GET /necdbweb/report/transactions/:id/payout-logs` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:127` |
| `ReportTransactionsController` | `GET /necdbweb/report/transactions/:id/corrections` | `JwtAuthGuard` | `src/modules/transactions/transactions.controller.ts:159` |
| `UsersController` | `GET /necdbweb/users` | `JwtAuthGuard` | `src/modules/users/users.controller.ts:5-6,44` |
| `UsersController` | `GET /necdbweb/users/activity-summary` | `JwtAuthGuard` | `src/modules/users/users.controller.ts:49` |
| `UsersController` | `GET /necdbweb/users/:id/sessions` | `JwtAuthGuard` | `src/modules/users/users.controller.ts:54` |
| `WalletManagementController` | `GET /necdbweb/wallet-management` | `JwtAuthGuard` | `src/modules/wallet-management/wallet-management.controller.ts:5-6,10` |
| `WalletManagementController` | `GET /necdbweb/wallet-management/:id` | `JwtAuthGuard` | `src/modules/wallet-management/wallet-management.controller.ts:28` |

---

## 5. Per-Tool Analysis & Field Classification

### Tool 1: `list_partners` (Identify connected partners)

#### Primary Candidate: `GET /necdbweb/payout-connectors`
- **Controller → Service → Model:**
  `PayoutConnectorsController.findAll` (`src/modules/payout-connectors/payout-connectors.controller.ts:10-13`) → `PayoutConnectorsService.findAll` (`src/modules/payout-connectors/payout-connectors.service.ts:23-131`) → `PayoutConnectorModel` (`src/models/payout_connector.model.ts:10-68`), `PayoutConnectorVersionModel` (`src/models/payout_connector_version.model.ts:9-83`), `PayoutConnectorCredentialModel` (`src/models/payout_connector_credential.model.ts:8-65`), `AdminUserModel`.
- **Parameters & Pagination:**
  - Query params: `protocol_type` (`'ALL'` or `'REST'|'SOAP'|'FORM_POST'|'SFTP'`), `environment` (`'ALL'` or `'SANDBOX'|'PRODUCTION'`), `status` (`'ALL'` or `'DRAFT'|'PENDING_APPROVAL'|'ACTIVE'|'INACTIVE'`) (`src/modules/payout-connectors/payout-connectors.service.ts:25-33`).
  - Pagination: None (returns all matching rows ordered by `id DESC`, `src/modules/payout-connectors/payout-connectors.service.ts:66`).
- **Authentication & Authorization:** `JwtAuthGuard` at controller level (`src/modules/payout-connectors/payout-connectors.controller.ts:6`). No role or permission check enforced.
- **Side Effects:** None (read-only Sequelize queries; `AuditInterceptor` skips `GET`, `src/middleware/audit.interceptor.ts:183`).
- **Data Scope:** Current state of all `payout_connectors` rows (no soft-delete or active-only filter unless `status` query param is passed).
- **Response Fields & Classification:**
  (Wrapped in `OK` envelope `payload: [...]`.)
  - `id` (`number`) — **allow** (`src/models/payout_connector.model.ts:17`)
  - `connector_code` / `code` (`string`) — **allow** (`src/models/payout_connector.model.ts:24`, `src/modules/payout-connectors/payout-connectors.service.ts:121`)
  - `connector_name` / `name` (`string`) — **allow** (`src/models/payout_connector.model.ts:30`, `src/modules/payout-connectors/payout-connectors.service.ts:122`)
  - `provider_name` / `provider` (`string`) — **allow** (`src/models/payout_connector.model.ts:36`, `src/modules/payout-connectors/payout-connectors.service.ts:123`)
  - `protocol_type` / `protocol` (`string`) — **allow** (`src/models/payout_connector.model.ts:42`, `src/modules/payout-connectors/payout-connectors.service.ts:124`)
  - `environment` (`string`) — **allow** (`src/models/payout_connector.model.ts:48`)
  - `status` (`string`) — **allow** (`src/models/payout_connector.model.ts:54`)
  - `active_version` (`number`) — **allow** (`src/models/payout_connector.model.ts:60`)
  - `has_pending_approval` (`boolean`) — **drop** (`src/modules/payout-connectors/payout-connectors.service.ts:127`)
  - `credentials_count` (`number`) — **drop** (`src/modules/payout-connectors/payout-connectors.service.ts:128`)
  - `created_at`, `updated_at` (`Date`) — **drop** (`src/models/payout_connector.model.ts:7-8`)
  - `versions[].config_json` (`string`) — **sensitive** (may contain internal URLs/endpoints/flow config, `src/modules/payout-connectors/payout-connectors.service.ts:39`)
  - `versions[].creator_email`, `versions[].approver_email`, `versions[].creator_username`, `versions[].creator_name`, `versions[].approver_username`, `versions[].approver_name`, `versions[].creator`, `versions[].approver` — **sensitive** (admin PII: emails/names/usernames, `src/modules/payout-connectors/payout-connectors.service.ts:96-109`)
  - `versions[].id`, `version_number`, `status`, `approval_status`, `change_summary`, `created_by`, `approved_by`, `approved_at`, `created_at` — **drop**
  - `active_version_obj`, `pending_version_obj` — **sensitive** (embeds `config_json` and creator/approver emails, `src/modules/payout-connectors/payout-connectors.service.ts:125-126`)
  - `credentials[]` (`id`, `credential_alias`, `credential_type`, `vault_path`, `last_rotated_at`, `created_at`) — **sensitive** (`vault_path` is an internal path; `credential_alias`/`credential_type` reveal auth structure, `src/modules/payout-connectors/payout-connectors.service.ts:62`)

- **Allow-list for `list_partners`:** `id`, `connector_code`, `connector_name`, `provider_name`, `protocol_type`, `environment`, `status`, `active_version`.

- **Sample Filtered Response (fake values):**
  ```json
  {
    "partners": [
      {
        "id": 101,
        "connector_code": "EXAMPLE_BANK_REST",
        "connector_name": "Example Bank Payout",
        "provider_name": "Example Bank Ltd",
        "protocol_type": "REST",
        "environment": "PRODUCTION",
        "status": "ACTIVE",
        "active_version": 2
      }
    ]
  }
  ```

#### Secondary Candidate (Banking Providers): `GET /necdbweb/banking-providers/meta`
- **Controller → Service → Model:** `BankingProvidersController.getMeta` (`src/modules/banking-providers/banking-providers.controller.ts:26-29`) → `BankingProvidersService.getMeta` (`src/modules/banking-providers/banking-providers.service.ts:152-215`) → `BankingProviderRouteModel`, `ProviderEntityMappingModel`, `ProviderWebhookEventModel`, `CurrencyModel`, `CountryModel`.
- **Notes:** Returns `provider_codes` (`string[]`, seeded with `'ROOTS'` plus distinct `provider_code` values), `service_names` (`['Roots']`), `capabilities`, `rails`, `currencies`, `countries` (`flag_url` is a URL → **sensitive** if external/internal path). `JwtAuthGuard` only; no pagination; read-only.

---

### Tool 2: `get_partner_status` (Retrieve integration status)

#### Primary Candidates: `GET /necdbweb/payout-connectors/:id` + `GET /necdbweb/payout-connectors/:id/cache-status`
- **Controller → Service → Model:**
  1. `PayoutConnectorsController.findOne` (`src/modules/payout-connectors/payout-connectors.controller.ts:15-18`) → `PayoutConnectorsService.findOne` (`src/modules/payout-connectors/payout-connectors.service.ts:133-224`) → `PayoutConnectorModel`, `PayoutConnectorVersionModel`, `PayoutConnectorCredentialModel`, `AdminUserModel`.
  2. `PayoutConnectorsController.getCacheStatus` (`src/modules/payout-connectors/payout-connectors.controller.ts:97-100`) → `PayoutConnectorsService.getConnectorCacheStatus` (`src/modules/payout-connectors/payout-connectors.service.ts:610-650`) → `PayoutConnectorModel` + Redis `TTL` checks on `payout:token:${connector_code}` and `payout:credentials:${connectorId}`.
- **Parameters:** Path param `id` (integer, coerced via `Number(id)`). No query params or pagination.
- **Authentication & Authorization:** `JwtAuthGuard` only; no role/permission check.
- **Side Effects:** Read-only DB and Redis `TTL` calls. Does **not** make outbound HTTP/SOAP calls to the partner.
- **Data Scope:** Current connector record and live Redis cache TTLs.
- **Response Fields & Classification:**
  - From `:id`:
    - `id`, `connector_code`, `connector_name`, `provider_name`, `protocol_type`, `environment`, `status`, `active_version` — **allow**
    - `has_pending_approval` (`boolean`) — **allow** (`src/modules/payout-connectors/payout-connectors.service.ts:222`)
    - `active_flow` (`object`, parsed `config_json`) — **sensitive** (contains partner endpoints/URLs and step definitions, `src/modules/payout-connectors/payout-connectors.service.ts:207-223`)
    - `versions[]`, `active_version_obj`, `pending_version_obj`, `credentials[]` — **sensitive** (emails, `config_json`, `vault_path`)
  - From `:id/cache-status` (`src/modules/payout-connectors/payout-connectors.service.ts:637-649`):
    - `connector_id` (`number`) — **allow**
    - `connector_code` (`string`) — **allow**
    - `token.is_cached` (`boolean`), `token.ttl_seconds` (`number`) — **allow**
    - `credentials.is_cached` (`boolean`), `credentials.ttl_seconds` (`number`) — **drop** (or **allow** as boolean health indicator; no secret values returned)

- **Allow-list for `get_partner_status`:** `id`, `connector_code`, `connector_name`, `provider_name`, `protocol_type`, `environment`, `status`, `active_version`, `has_pending_approval`, `token.is_cached`, `token.ttl_seconds`.

- **Sample Filtered Response (fake values):**
  ```json
  {
    "id": 101,
    "connector_code": "EXAMPLE_BANK_REST",
    "connector_name": "Example Bank Payout",
    "provider_name": "Example Bank Ltd",
    "protocol_type": "REST",
    "environment": "PRODUCTION",
    "status": "ACTIVE",
    "active_version": 2,
    "has_pending_approval": false,
    "token_cache": {
      "is_cached": true,
      "ttl_seconds": 1800
    }
  }
  ```

#### Secondary Candidate (Banking Providers): `GET /necdbweb/banking-providers/stats`
- **Controller → Service → Model:** `BankingProvidersController.getStats` (`src/modules/banking-providers/banking-providers.controller.ts:31-34`) → `BankingProvidersService.getStats` (`src/modules/banking-providers/banking-providers.service.ts:217-267`) → `BankingProviderRouteModel`, `ProviderEntityMappingModel`, `ProviderWebhookEventModel`, `ServiceIntegrationLogModel`.
- **Response fields:** `total_routes`, `active_routes`, `synced_users`, `active_virtual_accounts`, `total_webhooks`, `failed_webhooks`, `roots_api_logs`, `roots_api_errors` (all `number`, all-time totals; `synced_users` / `active_virtual_accounts` are aggregate counts). **allow** for banking-provider aggregate status, though scoped to `Roots` / banking routes only.

---

### Tool 3: `get_service_health` (Retrieve service health information)

- **Verdict:** `none` (Confidence: High).
- **Findings:**
  - `GET /necdbweb` (`src/app.controller.ts:8-10`, `src/app.service.ts:5-7`) returns the static string `'Hello World!'` with no database, Redis, or queue checks.
  - Searching `src/` for `health`, `readiness`, `liveness`, `metrics`, `/ping` returned **no health-check endpoints**.
  - `GET /necdbweb/gateway-logs/stats` (`src/modules/gateway-logs/gateway-logs.controller.ts:21-24`, `src/modules/gateway-logs/gateway-logs.service.ts:85-120`) returns all-time log counts (`total_logs`, `success_logs`, `error_logs`, `service_count`, `service_breakdown`), not live service health, DB/Redis status, or uptime.

---

### Tool 4: `get_sanitised_logs` (Inspect approved operational logs)

#### Primary Candidate: `GET /necdbweb/gateway-logs`
- **Controller → Service → Model:**
  `GatewayLogsController.listLogs` (`src/modules/gateway-logs/gateway-logs.controller.ts:26-29`) → `GatewayLogsService.listLogs` (`src/modules/gateway-logs/gateway-logs.service.ts:122-227`) → `ServiceIntegrationLogModel` (`src/models/service_integration_log.model.ts:3-69`).
- **Parameters & Pagination:**
  - Query params: `page` (default `1`, min `1`), `limit` (default `20`, clamped `1..100` at `src/modules/gateway-logs/gateway-logs.service.ts:17-22`), `service_name`, `api_name`, `ref_id`, `search`, `status` (`'success'|'error'|'failed'|'2xx'|'3xx'|'4xx'|'5xx'` or exact code), `date_from`, `date_to` (`src/modules/gateway-logs/gateway-logs.service.ts:126-199`).
- **Authentication & Authorization:** `JwtAuthGuard` only (`src/modules/gateway-logs/gateway-logs.controller.ts:11`); no role/permission check.
- **Side Effects:** None (read-only `findAndCountAll`).
- **Data Scope:** Excludes `service_name` `null`, `'Roots'`, and `'Ett'` (`excludedServices = ['Roots', 'Ett']`, `src/modules/gateway-logs/gateway-logs.service.ts:43-52`). Explicitly omits `request_body` and `response_body` from `attributes` (`src/modules/gateway-logs/gateway-logs.service.ts:203-212`).
- **Response Fields & Classification:**
  - `rows[].id` (`number`) — **allow** (`src/models/service_integration_log.model.ts:13`)
  - `rows[].created_at` (`Date`) — **allow** (`src/models/service_integration_log.model.ts:19`)
  - `rows[].service_name` (`string | null`) — **allow** (`src/models/service_integration_log.model.ts:25`)
  - `rows[].api_name` (`string | null`) — **allow** (`src/models/service_integration_log.model.ts:31`)
  - `rows[].status` (`string | null`) — **allow** (`src/models/service_integration_log.model.ts:55`)
  - `rows[].retry` (`number | null`) — **allow** (`src/models/service_integration_log.model.ts:67`)
  - `rows[].api_url` (`string | null`) — **sensitive** (external/internal URL, may contain query params/IDs, `src/models/service_integration_log.model.ts:37`)
  - `rows[].ref_id` (`string | null`) — **sensitive** (transaction/reference identifier, `src/models/service_integration_log.model.ts:61`)
  - `total`, `page`, `limit`, `totalPages` (`number`) — **allow** (`src/modules/gateway-logs/gateway-logs.service.ts:220-226`)

- **Allow-list for `get_sanitised_logs`:** `rows[].id`, `rows[].created_at`, `rows[].service_name`, `rows[].api_name`, `rows[].status`, `rows[].retry`, `total`, `page`, `limit`, `totalPages`.

- **Sample Filtered Response (fake values):**
  ```json
  {
    "rows": [
      {
        "id": 9001,
        "created_at": "2026-01-15T10:30:00.000Z",
        "service_name": "ExamplePartner",
        "api_name": "CreatePayout",
        "status": "200",
        "retry": 0
      }
    ],
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
  ```

#### Secondary Candidate: `GET /necdbweb/banking-providers/api-logs`
- **Controller → Service → Model:** `BankingProvidersController.listApiLogs` (`src/modules/banking-providers/banking-providers.controller.ts:88-91`) → `BankingProvidersService.listApiLogs` (`src/modules/banking-providers/banking-providers.service.ts:830-926`) → `ServiceIntegrationLogModel`.
- **Notes:** Same table and `attributes` as `gateway-logs` (`id`, `created_at`, `service_name`, `api_name`, `api_url`, `status`, `ref_id`, `retry`), pagination clamped `1..100` (`src/modules/banking-providers/banking-providers.service.ts:35-40`), defaults `service_name` to `'Roots'` (`src/modules/banking-providers/banking-providers.service.ts:843`). Same **sensitive** classification for `api_url` and `ref_id`.

---

## 6. Do Not Call

| Route | Reason | Source |
|---|---|---|
| `GET /necdbweb/payout-connectors/:id/credentials` | Returns connector credential metadata (`credential_alias`, `credential_type`, `vault_path`, `masked_value`, `is_configured`). | `src/modules/payout-connectors/payout-connectors.controller.ts:68-71`, `src/modules/payout-connectors/payout-connectors.service.ts:489-513` |
| `GET /necdbweb/gateway-logs/:id` | Returns full `request_body`, `response_body`, `parsed_request_body`, `parsed_response_body`, `api_url`, `ref_id`. | `src/modules/gateway-logs/gateway-logs.controller.ts:31-34`, `src/modules/gateway-logs/gateway-logs.service.ts:229-247` |
| `GET /necdbweb/banking-providers/api-logs/:id` | Returns full `request_body`, `response_body`, `parsed_request_body`, `parsed_response_body`, `api_url`, `ref_id`. | `src/modules/banking-providers/banking-providers.controller.ts:93-96`, `src/modules/banking-providers/banking-providers.service.ts:928-942` |
| `GET /necdbweb/banking-providers/webhook-events/:id` | Returns raw `payload_json` and `parsed_payload` from provider webhooks. | `src/modules/banking-providers/banking-providers.controller.ts:82-85`, `src/modules/banking-providers/banking-providers.service.ts:813-825` |
| `GET /necdbweb/payout-release/:id/logs` & `GET /necdbweb/report/transactions/:id/payout-logs` | Returns raw `request_body`, `response_body`, `api_url`, and `secret_number` from `service_integration_log` and transaction `additional_info`. | `src/modules/payout-release/payout-release.controller.ts:60-63`, `src/modules/transactions/transactions.controller.ts:127-130`, `src/modules/payout-release/payout-release.service.ts:1299-1345` |
| `GET /necdbweb/end-users/otps/:email` | Returns user OTP records by email. | `src/modules/end-users/end-users.controller.ts:26` |
| `GET /necdbweb/end-users/:userId/profile`, `activity-logs*` | Returns customer PII and activity logs. | `src/modules/end-users/end-users.controller.ts:62-84` |
| `GET /necdbweb/banking-providers/entity-mappings*` | Syncs/exposes customer and virtual account mappings. | `src/modules/banking-providers/banking-providers.controller.ts:66-74` |
| `GET /necdbweb/audit-logs/list` | Returns raw `payload`, `ip_address`, `username`, `endpoint` from `admin_activity_logs` with no `limit` upper bound (`Number(limit)` passed straight to Sequelize). | `src/modules/audit-logs/audit-logs.controller.ts:10-16`, `src/modules/audit-logs/audit-logs.service.ts:6-14` |

---

## 7. Security Findings

1. **Hardcoded fallback JWT secret:** Both `AuthModule` (`src/modules/auth/auth.module.ts:16`) and `JwtStrategy` (`src/middleware/guards/jwt.strategy.ts:15`) fall back to a hardcoded secret string when `process.env.JWTKEY` is unset.
2. **No role or permission enforcement on `JwtAuthGuard` routes (widens MCP token access):** `POST /necdbweb/auth/mcp-token` issues a full admin JWT (`token_type: 'mcp'`) accepted by `JwtStrategy.validate` (`src/middleware/guards/jwt.strategy.ts:19-56`). None of the candidate GET controllers (`PayoutConnectorsController`, `BankingProvidersController`, `GatewayLogsController`) check `roleid` or menu permissions, and the same MCP token can also invoke `POST`/`PUT`/`PATCH`/`DELETE` routes across the Admin Service.
3. **Redis fail-open in `JwtStrategy.validate`:** Non-`UnauthorizedException` Redis errors are caught and only logged via `console.warn` (`src/middleware/guards/jwt.strategy.ts:47-51`). If Redis is unreachable, revoked accounts (`revoked:admin:${uId}`) and logged-out MCP sessions are not rejected.
4. **No `TurnstileGuard` or rate limiting on `POST /necdbweb/auth/mcp-token`:** Unlike `login`, `mcp-token` has no Turnstile check (`src/modules/auth/auth.controller.ts:70-79`). However, `validateAdminCredentials` still enforces the 3-attempt permanent account lockout (`src/modules/auth/auth.service.ts:231-243`), which means brute-forcing `mcp-token` can lock out an admin account.
5. **Unauthenticated `GET` endpoints:** `GET /necdbweb` (`src/app.controller.ts:4-11`), `GET /necdbweb/delivery-methods/list` (`src/modules/delivery-methods/delivery-methods.controller.ts:10`), `GET /necdbweb/income-sources/list` (`src/modules/income-sources/income-sources.controller.ts:10`), `GET /necdbweb/payment-methods/list` & `:id` (`src/modules/payment-method/payment-method.controller.ts:30,35`), `GET /necdbweb/purposes/list` (`src/modules/purposes/purposes.controller.ts:13`), and `GET /necdbweb/relationships/list` (`src/modules/relationships/relationships.controller.ts:10`) have no `JwtAuthGuard`. (`CustomerRiskAssessmentController` guard status is unverified beyond line 1.)

---

## 8. Gaps & Proposed Read-Only Endpoints

### Gap 1: `get_service_health` (No endpoint exists)
- **Proposed endpoint:** `GET /necdbweb/health` (protected by `JwtAuthGuard`, read-only).
- **Proposed behavior:**
  - Run `SELECT 1` against Sequelize DB (`DatabaseModule`) and `PING` against Redis (`REDIS_CONNECTION`), returning boolean status + latency_ms for each dependency.
  - Return `status` (`'ok' | 'degraded'`), `uptime_seconds`, `timestamp`, and dependency statuses without exposing hostnames, connection strings, or credentials.

### Gap 2: `get_sanitised_logs` (Server-side sanitisation)
- Existing `GET /necdbweb/gateway-logs` and `GET /necdbweb/banking-providers/api-logs` still return `api_url` and `ref_id`, and split `Roots`/`Ett` from other services.
- **Proposed improvement (or dedicated endpoint `GET /necdbweb/mcp/logs`):** Exclude `api_url`, `ref_id`, `request_body`, `response_body`, and restrict to a read-only MCP role.

---

## 9. Questions for the Service Owner

1. **Partner definition:** Should `list_partners` and `get_partner_status` represent `payout_connectors`, `banking_providers` (`Roots`, etc.), or a combined view of both?
2. **Service log scope:** `GET /necdbweb/gateway-logs` explicitly excludes `Roots` and `Ett` (`src/modules/gateway-logs/gateway-logs.service.ts:43-52`), while `GET /necdbweb/banking-providers/api-logs` defaults to `Roots` (`src/modules/banking-providers/banking-providers.service.ts:843`). Should `get_sanitised_logs` query both or only `gateway-logs`?
3. **MCP account scoping:** Will a dedicated, least-privilege `roleid` + guard be added for `token_type: 'mcp'` so the MCP token cannot call mutating admin endpoints?
4. **Deployment configuration:** What values are configured for `PORT`, `JWTKEY` (confirming the hardcoded fallback is overridden), and `MCP_TOKEN_VALIDITY_DAYS` in target environments?
