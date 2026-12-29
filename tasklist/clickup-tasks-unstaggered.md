# NEC MCP Server — ClickUp Task List (Unstaggered)

## Phase 1: Core Pilot

1. **Task Title:** Spec, Rules & Security Architecture
   **Task Details:** Define read-only pilot scope (`NEC-01`, `NEC-03`, `NEC-07`) in `spec.md`, `plan.md`, and `tasks.md`. Status: Done.
   **Task Start Date - Task End Date:** 21-12-2026 - 22-12-2026

2. **Task Title:** Clean Starter: Legacy Module Removal & Dependency Pruning
   **Task Details:** Remove legacy modules (`auth`, `user`, `apifetch`, `email-send`, `telegraphic-transfer`), Kafka, Redis, `cipher.ts`, `i18n-2`, Swagger, and JWT-issuing guards; consolidate `package-lock.json`. Status: Done.
   **Task Start Date - Task End Date:** 26-12-2026 - 27-12-2026

3. **Task Title:** Startup Validation, CORS, Logging & Container Hardening
   **Task Details:** Add `.env.example`, `.gitignore`, `.dockerignore`, `env.validation.ts`, CORS allowlist, no-body/no-auth `LoggerMiddleware`, Node 24 `Dockerfile`, and Jest/TS fixes. Status: Done.
   **Task Start Date - Task End Date:** 28-12-2026 - 29-12-2026

4. **Task Title:** MCP Streamable HTTP Endpoint & `list_systems` Tool
   **Task Details:** Install `@nestjs/mcp`, MCP SDK, and `zod`; expose `/mcp` and `list_systems` (`NEC-01`..`NEC-15` sample registry); pass `test/mcp.e2e-spec.ts`. Status: Done.
   **Task Start Date - Task End Date:** 30-12-2026 - 31-12-2026

5. **Task Title:** OIDC JWT Verification, Policy RBAC, Rate Limit & Fail-Closed Audit
   **Task Details:** Implement `AuthVerifierService` (`<= 15m` TTL), `PolicyService` (deny-by-default tool & `system_id` scopes, `revoked_agents`), `RateLimiterService`, `AuditService`, and `test/security.e2e-spec.ts`. Status: Done.
   **Task Start Date - Task End Date:** 01-01-2027 - 02-01-2027

6. **Task Title:** Read-Only Evidence Tools & Sanitized Import CLI
   **Task Details:** Add evidence models, `list_open_defects`, `get_uat_status`, `get_test_results` (paginated, `not_available` fallback), JSON/CSV importer (`--reviewed-by <name>` + PII/secret filter), and `evidence.e2e-spec.ts`. Status: Done.
   **Task Start Date - Task End Date:** 03-01-2027 - 04-01-2027

7. **Task Title:** SQL Server (`mssql`/`tedious`) Migration, SQL Logging & Audit Hardening
   **Task Details:** Replace `pg` with `tedious` + `db/mssql-setup.sql` + `npm run db:init`; enforce `INSERT`-only `audit_logs` (no `OUTPUT`/`RETURNING`), `allowedSystems` scoping when `system_id` omitted, `server/discover` & `tool_call_rejected` labels, `logging: false`, and configurable `HOST` / `MCP_ALLOWED_HOSTS`. Status: Done.
   **Task Start Date - Task End Date:** 05-01-2027 - 06-01-2027

8. **Task Title:** DB-Backed Emergency Disconnect & Master Plan Alignment
   **Task Details:** Add `mcp_controls.block_all_agents` (checked on every `/mcp` request including `tools/list`, fail-closed if unreadable), `agent_revoked` audit proof in `mssql-permissions.e2e-spec.ts`, and 6-phase Master Plan sync. Status: Done.
   **Task Start Date - Task End Date:** 07-01-2027 - 07-01-2027

9. **Task Title:** Infrastructure Verification & Repo Handover
   **Task Details:** Run `test/mssql-permissions.e2e-spec.ts` against disposable SQL Server test DB (`TEST_MSSQL_ADMIN_URL`), verify on Node 24, build Docker image, and complete human git/secret rotation tasks. Status: Open / Needs Infra.
   **Task Start Date - Task End Date:** 08-01-2027 - 09-01-2027

---

## Phase 2: UAT Admin Service Integration (Blocked)

10. **Task Title:** Obtain UAT Access, Non-OTP Service Key & API Docs
    **Task Details:** Get UAT base URL, read-only non-OTP API key / `client_credentials`, and `GET` endpoint specs from Admin Service owner. Status: Blocked (External Dependency).
    **Task Start Date - Task End Date:** 10-01-2027 - 11-01-2027

11. **Task Title:** Build Strict `GET`-Only UAT HTTP Client & Field Allowlister
    **Task Details:** Implement path allowlist, timeouts, response size cap, env-only key (never logged), and drop unknown/PII fields. Status: Blocked on #10.
    **Task Start Date - Task End Date:** 12-01-2027 - 13-01-2027

12. **Task Title:** Implement 4 UAT Tools (`get_service_health`, `list_partners`, `get_partner_status`, `get_sanitised_logs`)
    **Task Details:** Add unit, E2E (mocked), and path/method-denial tests; update `README.md`. Status: Blocked on #11.
    **Task Start Date - Task End Date:** 14-01-2027 - 15-01-2027

---

## Phase 3: UAT Readiness & Security

13. **Task Title:** IdP JWKS Enforcement, Env Profiles & Grant Expiry
    **Task Details:** Require `OIDC_JWKS_URI`, disable `OIDC_PUBLIC_KEY_PEM` outside dev/test, separate dev/UAT/prod configs, and add `expires_at` on agent grants. Status: Backlog.
    **Task Start Date - Task End Date:** 16-01-2027 - 17-01-2027

14. **Task Title:** Health Endpoint, Central Logging & Denial Alerting
    **Task Details:** Add `/health`, central log shipping, and denial spike alerts. Status: Backlog.
    **Task Start Date - Task End Date:** 18-01-2027 - 19-01-2027

15. **Task Title:** Security Regression Suite & Reviewer Documentation Pack
    **Task Details:** Add injection, secret-leakage, write-attempt, and revocation tests; complete architecture, security controls, onboarding, and known-limitations docs for independent sign-off. Status: Backlog.
    **Task Start Date - Task End Date:** 20-01-2027 - 22-01-2027
