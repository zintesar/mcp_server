# NEC MCP Server — ClickUp Task List (Fresh, Granular)

## Phase 1: Core Pilot

1. **Task Title:** Define Phase 1 Scope & Rules
   **Task Details:** Document read-only pilot boundaries (`NEC-01`, `NEC-03`, `NEC-07`), security rules, and fail-closed guarantees in `spec.md`. Status: Done.
   **Task Start Date - Task End Date:** 20-12-2026 - 20-12-2026

2. **Task Title:** Create Implementation Plan & Task Checklist
   **Task Details:** Break down the 4-step Phase 1 build and verification criteria in `plan.md` and `tasks.md`. Status: Done.
   **Task Start Date - Task End Date:** 20-12-2026 - 20-12-2026

3. **Task Title:** Remove Legacy Feature Modules
   **Task Details:** Delete `auth`, `user`, `apifetch`, `email-send`, and `telegraphic-transfer` modules and their DTOs/models from `src/`. Status: Done.
   **Task Start Date - Task End Date:** 21-12-2026 - 21-12-2026

4. **Task Title:** Remove Kafka, Redis, Cipher, i18n & Swagger
   **Task Details:** Strip unused `kafka`, `redis`, `cipher.ts`, `interceptor.ts`, `responseHelper.ts`, `locales/`, `ssl/`, and Swagger/JWT-issuing guards. Status: Done.
   **Task Start Date - Task End Date:** 21-12-2026 - 21-12-2026

5. **Task Title:** Prune Dependencies & Consolidate Lockfile
   **Task Details:** Remove unused npm packages (`kafkajs`, `ioredis`, `passport*`, `@nestjs/jwt`, `bcryptjs`, etc.) and regenerate a single `package-lock.json`. Status: Done.
   **Task Start Date - Task End Date:** 21-12-2026 - 21-12-2026

6. **Task Title:** Add Startup Env Validation & `.env.example`
   **Task Details:** Create `.env.example` (names only), `.gitignore`, `.dockerignore`, and `ConfigModule.forRoot({ validate: validateEnv })` to fail fast on missing config. Status: Done.
   **Task Start Date - Task End Date:** 22-12-2026 - 22-12-2026

7. **Task Title:** Harden CORS, HTTP Bootstrap & Winston Logging
   **Task Details:** Remove hardcoded SSL certs from `src/main.ts`, restrict CORS to `CORS_ALLOWED_ORIGINS`, and strip request bodies and `Authorization` headers from `LoggerMiddleware`. Status: Done.
   **Task Start Date - Task End Date:** 22-12-2026 - 22-12-2026

8. **Task Title:** Update Dockerfile, TypeScript & Jest ESM Config
   **Task Details:** Configure Node 24 non-root `Dockerfile`, fix `tsconfig.json`, configure `jest-e2e.json` for ESM, and pass Step 1 build/lint/unit checks. Status: Done.
   **Task Start Date - Task End Date:** 22-12-2026 - 22-12-2026

9. **Task Title:** Install MCP Packages & Configure `/mcp` Endpoint
   **Task Details:** Install `@nestjs/mcp`, `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and `zod`; mount Streamable HTTP `/mcp` in `NecMcpModule`. Status: Done.
   **Task Start Date - Task End Date:** 26-12-2026 - 26-12-2026

10. **Task Title:** Implement `list_systems` Tool & Sample Registry
    **Task Details:** Create `NEC-01`..`NEC-15` sample registry (`NEC-01`, `NEC-03`, `NEC-07` as `hosted access only`) and verify with `test/mcp.e2e-spec.ts`. Status: Done.
    **Task Start Date - Task End Date:** 26-12-2026 - 26-12-2026

11. **Task Title:** Implement OIDC Bearer Token Verifier
    **Task Details:** Build `AuthVerifierService` using `jose` to validate signature, `iss`, `aud`, `exp`/`nbf`, distinct agent ID, and `<= 15m` token lifetime. Status: Done.
    **Task Start Date - Task End Date:** 27-12-2026 - 27-12-2026

12. **Task Title:** Implement Deny-by-Default Policy, Revocation & Rate Limiter
    **Task Details:** Build `PolicyService` (per-agent tool & `system_id` allowlists, `revoked_agents`, `MCP_REVOKED_AGENTS`) and in-memory `RateLimiterService`. Status: Done.
    **Task Start Date - Task End Date:** 27-12-2026 - 27-12-2026

13. **Task Title:** Implement Fail-Closed Audit Logging & Security Guard
    **Task Details:** Add `AuditLogModel`, `AuditService`, `McpSecurityGuard`, and `McpAuditMiddleware` to audit every allowed/denied call and return no data on failure; pass `test/security.e2e-spec.ts`. Status: Done.
    **Task Start Date - Task End Date:** 27-12-2026 - 27-12-2026

14. **Task Title:** Create Evidence Sequelize Models & Pagination Service
    **Task Details:** Add `EvidenceDefectModel`, `EvidenceUatCaseModel`, `EvidenceTestRunModel`, and `EvidenceService` with cursor pagination and `not_available` fallback. Status: Done.
    **Task Start Date - Task End Date:** 28-12-2026 - 28-12-2026

15. **Task Title:** Expose Read-Only Evidence MCP Tools
    **Task Details:** Implement `list_open_defects`, `get_uat_status`, and `get_test_results` in `EvidenceToolsService` with `zod` schemas, `readOnlyHint`, and `test/evidence.e2e-spec.ts`. Status: Done.
    **Task Start Date - Task End Date:** 28-12-2026 - 28-12-2026

16. **Task Title:** Build Sanitized Evidence Import CLI
    **Task Details:** Implement `src/cli/import-evidence.ts` and `evidence-importer.ts` with JSON/CSV parsing, `zod` validation, `--reviewed-by <name>`, and tightened PII/secret regex filters (`evidence-importer.spec.ts`). Status: Done.
    **Task Start Date - Task End Date:** 28-12-2026 - 28-12-2026

17. **Task Title:** Migrate to SQL Server (`mssql`/`tedious`) & SQLite `db:init`
    **Task Details:** Replace `pg` with `tedious`, refuse `sqlite` in `production`, add `DB_ENCRYPT`/`DB_TRUST_SERVER_CERTIFICATE`, add `src/cli/db-init.ts`, and author idempotent `db/mssql-setup.sql`. Status: Done.
    **Task Start Date - Task End Date:** 29-12-2026 - 29-12-2026

18. **Task Title:** Enforce `INSERT`-Only Audit, `allowedSystems` Scoping & Clean Labels
    **Task Details:** Remove `OUTPUT`/`RETURNING` from `AuditService`, scope `list_open_defects` to `allowedSystems` when `system_id` is omitted, fix `server/discover` & `tool_call_rejected` audit labels, and never record unverified token claims. Status: Done.
    **Task Start Date - Task End Date:** 29-12-2026 - 29-12-2026

19. **Task Title:** Disable SQL Logging & Make `HOST` / `MCP_ALLOWED_HOSTS` Configurable
    **Task Details:** Set Sequelize `logging: false`, remove DB transport from `winstonLog.ts`, respect `HOST` in `src/main.ts`, configure `MCP_ALLOWED_HOSTS`, and sync `README.md` / `GEMINI.md` / `PROJECT_CONTEXT.md`. Status: Done.
    **Task Start Date - Task End Date:** 29-12-2026 - 29-12-2026

20. **Task Title:** Implement DB-Backed Emergency Disconnect Switch
    **Task Details:** Add `McpControlModel` (`mcp_controls.block_all_agents`), check on every `/mcp` request including `tools/list`, fail closed if unreadable, grant `SELECT`-only to `nec_mcp_server`, and document SQLite/SQL Server toggle commands. Status: Done.
    **Task Start Date - Task End Date:** 30-12-2026 - 30-12-2026

21. **Task Title:** Add Revocation Audit Reason Check & Sync Master Plan
    **Task Details:** Update `test/mssql-permissions.e2e-spec.ts` to assert `decision = deny` and `reason = agent_revoked` in `dbo.audit_logs`, and align `spec/` to the 6-phase Master Plan. Status: Done.
    **Task Start Date - Task End Date:** 30-12-2026 - 30-12-2026

22. **Task Title:** Execute SQL Server Permission E2E Tests
    **Task Details:** Provision disposable SQL Server test database and run `test/mssql-permissions.e2e-spec.ts` (`TEST_MSSQL_ADMIN_URL`) as `nec_mcp_server`. Status: Open / Needs Infra.
    **Task Start Date - Task End Date:** 31-12-2026 - 31-12-2026

23. **Task Title:** Verify Node 24 Runtime & Build Docker Image
    **Task Details:** Run full `npm ci`, `build`, `lint`, `test`, `test:e2e`, `npm audit`, and secret scan on Node 24, and build/smoke-test the `Dockerfile`. Status: Open / Needs Infra.
    **Task Start Date - Task End Date:** 31-12-2026 - 01-01-2027

24. **Task Title:** Repo Handover & Secret/Certificate Rotation (Human)
    **Task Details:** Initialize fresh git repo, push to new private repository, and rotate any secrets/certificates from legacy history. Status: Open (Human Task).
    **Task Start Date - Task End Date:** 01-01-2027 - 01-01-2027

---

## Phase 2: UAT Admin Service Integration

25. **Task Title:** Obtain UAT Base URL & Non-OTP Read-Only Credential
    **Task Details:** Configured `UAT_ADMIN_BASE_URL` and `POST /auth/mcp-token` 90-day bearer token integration via env vars (`UAT_ADMIN_USERNAME`, `UAT_ADMIN_PASSWORD`). Status: Done.
    **Task Start Date - Task End Date:** 02-01-2027 - 03-01-2027

26. **Task Title:** Collect UAT `GET` API Specs & Approved Field List
    **Task Details:** Completed static Admin Service endpoint analysis and field classification in `docs/ADMIN_ENDPOINT_REPORT.md` (`get_service_health` has no upstream endpoint yet). Status: Done (Partial — `get_service_health` upstream gap).
    **Task Start Date - Task End Date:** 03-01-2027 - 04-01-2027

27. **Task Title:** Build Strict `GET`-Only UAT HTTP Client
    **Task Details:** Implemented `UatAdminClient` with explicit `GET`-path allowlist (`UAT_ADMIN_GET_ALLOWLIST`), 90-day token caching/401 refresh, request timeout, response size cap, and env-only auth (never logged). Status: Done.
    **Task Start Date - Task End Date:** 04-01-2027 - 05-01-2027

28. **Task Title:** Implement Response Sanitizer & Field Allowlister
    **Task Details:** Implemented `uat-admin.sanitizer.ts` to drop unknown fields and strip `config_json`, `active_flow`, `credentials`, `vault_path`, emails, `api_url`, `ref_id`, and request/response bodies. Status: Done.
    **Task Start Date - Task End Date:** 05-01-2027 - 05-01-2027

29. **Task Title:** Implement `get_service_health` & `list_partners` Tools
    **Task Details:** Exposed both read-only tools in `UatAdminToolsService` with `zod` schemas, `McpSecurityGuard`, `allowedSystems` (`NEC-03`), `source`, `recorded_at`, and `not_available` fallback for `get_service_health`. Status: Done (health returns `not_available` until upstream `/health` exists).
    **Task Start Date - Task End Date:** 06-01-2027 - 06-01-2027

30. **Task Title:** Implement `get_partner_status` & `get_sanitised_logs` Tools
    **Task Details:** Exposed both read-only tools with pagination, `Roots` log routing (`/banking-providers/api-logs`), `not_available` fallback, and strict field sanitization. Status: Done.
    **Task Start Date - Task End Date:** 07-01-2027 - 07-01-2027

31. **Task Title:** Add UAT Unit, E2E & Path/Method-Denial Tests
    **Task Details:** Added unit tests (`uat-admin.client.spec.ts`, `uat-admin.sanitizer.spec.ts`, `uat-admin.service.spec.ts`) and E2E tests (`test/uat-admin.e2e-spec.ts`) with mocked responses and path-denial checks. Status: Done.
    **Task Start Date - Task End Date:** 08-01-2027 - 08-01-2027

---

## Phase 3: UAT Readiness & Security

32. **Task Title:** Enforce Company IdP JWKS & Disable Local Keys in UAT/Prod
    **Task Details:** Require `OIDC_JWKS_URI` and reject `OIDC_PUBLIC_KEY_PEM` outside `development`/`test` in `env.validation.ts` and `AuthVerifierService`. Status: Done.
    **Task Start Date - Task End Date:** 09-01-2027 - 09-01-2027

33. **Task Title:** Separate Development, UAT & Production Config Profiles
    **Task Details:** Added `uat` profile support (`DB_NAME_UAT`, `database.config.ts`, `env.validation.ts`) and `.env.development.example`, `.env.uat.example`, `.env.production.example`. Status: Done.
    **Task Start Date - Task End Date:** 10-01-2027 - 10-01-2027

34. **Task Title:** Add Expiry Dates to Agent Access Grants
    **Task Details:** Added `expires_at` on `AgentPolicy` and `PolicyService` (`policy_grant_expired` / `policy_grant_invalid_expiry` fail-closed denial + audit). Status: Done.
    **Task Start Date - Task End Date:** 11-01-2027 - 11-01-2027

35. **Task Title:** Add Health Endpoint, Central Logging & Denial Alerts
    **Task Details:** Exposed `GET /health`, added central HTTP log forwarding (`LOG_FORWARD_URL`), and added `AlertingService` hooks for kill-switch and repeated denial events. Status: Done.
    **Task Start Date - Task End Date:** 12-01-2027 - 13-01-2027

36. **Task Title:** Add Injection, Leakage, Write & Revocation Security Tests
    **Task Details:** Expanded `test/security.e2e-spec.ts` covering SQL/prompt injection payloads, secret leakage prevention, write-attempt rejection, and live DB revocation. Status: Done.
    **Task Start Date - Task End Date:** 13-01-2027 - 14-01-2027

37. **Task Title:** Complete Architecture, Controls, Onboarding & Limitations Docs
    **Task Details:** Created `docs/ARCHITECTURE.md`, `docs/SECURITY_CONTROLS.md`, `docs/AGENT_ONBOARDING.md`, and `docs/KNOWN_LIMITATIONS.md` for independent reviewer sign-off. Status: Done.
    **Task Start Date - Task End Date:** 14-01-2027 - 15-01-2027
