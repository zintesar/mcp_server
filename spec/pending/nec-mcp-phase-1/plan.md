# Plan: NEC MCP Server (Master Plan)

Build and harden the read-only NestJS Model Context Protocol (MCP) server for 3BC AI agents to assess NEC Digital systems across six gated phases, working one phase at a time.

---

## Phase 1: Core Pilot (SQLite + Microsoft SQL Server)

- **Starter & Bootstrap (`src/main.ts`, `src/app.module.ts`, `src/config/`)**:
  - Clean NestJS 12 / TypeScript starter on Node 24 with `npm` (`package-lock.json`), `ConfigModule.forRoot({ validate: validateEnv })` fail-fast validation, strict CORS allowlist, and non-root `Dockerfile`.
  - Winston logging (`src/config/winstonLog.ts`, `src/middleware/loggerMiddleware.ts`) to console and rotating `logs/` files only (no database logging, no request body/`Authorization` logging, Sequelize `logging: false`).
- **MCP Endpoint & Initial Tools (`src/modules/mcp/`, `src/modules/evidence/`)**:
  - `/mcp` Streamable HTTP via `@nestjs/mcp` with configurable `HOST`, `PORT`, and `MCP_ALLOWED_HOSTS`.
  - 4 read-only tools: `list_systems` (`NEC-01`..`NEC-15` sample registry), `list_open_defects`, `get_uat_status`, `get_test_results` (all `zod`-validated, paginated, scoped to `allowedSystems` even when `system_id` is omitted, returning `not_available` when missing, with `source` and `recorded_at`).
- **Security & Audit (`src/modules/security/`, `src/modules/audit/`)**:
  - `AuthVerifierService`: external OIDC/Keycloak bearer JWT verification (signature, `iss`, `aud`, `exp`/`nbf`, `<= 15m` lifetime, distinct agent identity).
  - `PolicyService`: deny-by-default tool scopes and `allowedSystems`, per-request revocation (`revoked_agents` / `MCP_REVOKED_AGENTS`), and DB-backed emergency disconnect (`mcp_controls.block_all_agents` + `MCP_BLOCK_ALL_AGENTS` override, checked on every `/mcp` request including `tools/list`, fail-closed if unreadable).
  - `RateLimiterService`: per-agent in-memory rate limiter.
  - `AuditService` & `McpAuditMiddleware`: `INSERT`-only `audit_logs` writes (no `OUTPUT`/`RETURNING`), fail-closed on audit failure, unverified tokens recorded as `unverified`, denied calls never labeled `authorized`.
- **Databases & Importer (`db/mssql-setup.sql`, `src/cli/`)**:
  - SQLite (`npm run db:init` for dev, `:memory:` for unit/e2e tests; refused in `production`); Microsoft SQL Server (`mssql` / `tedious`) for UAT/production with least-privilege `nec_mcp_server` and `nec_mcp_importer` users.
  - `src/cli/import-evidence.ts`: JSON/CSV importer with `zod`, `--reviewed-by <name>`, and regex-based PII/secret rejection.
  - `test/mssql-permissions.e2e-spec.ts`: verifies SQL Server permissions, pagination, Bangla text, `DATETIMEOFFSET`, and `agent_revoked` audit reason against `TEST_MSSQL_ADMIN_URL` (containing `test`).

---

## Phase 2: Connect the Admin Service (UAT) *(Blocked on UAT URL, read-only key, API description)*

- **Read-Only UAT Client (`src/modules/uat-admin/`)**:
  - Explicit `GET`-only path allowlist, strict request timeout, and response byte limit; reject any other HTTP method or path.
  - API key sourced from environment variables and never logged.
  - Strict field allowlisting (drop unknown fields; strip passwords, keys, emails, IPs, names, request bodies).
- **MCP Tools (in order)**:
  - `get_service_health`, `list_partners`, `get_partner_status`, `get_sanitised_logs` following all tool conventions (`zod` schemas, `McpSecurityGuard`, `allowedSystems`, pagination, `not_available`, `source` + `recorded_at`).

---

## Phase 3: UAT Readiness & Security

- Enforce company IdP JWKS (`OIDC_JWKS_URI`); disable static `OIDC_PUBLIC_KEY_PEM` outside `development`/`test`.
- Separate `development`, `uat`, and `production` configuration profiles.
- Add expiry timestamps (`expires_at`) on per-agent access grants in `PolicyService`.
- Add `/health` endpoint, central log shipping integration, and denial alerting hooks.
- Build and verify `Dockerfile` with reverse-proxy TLS; add security tests for injection, secret leakage, write attempts, and revocation; complete architecture, security controls, onboarding, and known-limitations docs for independent review.

---

## Phase 4: 3BC Pilot *(Blocked on written approval of tool list & NEC data rules)*

- Confirm 3BC's MCP protocol version and sign-in flow; add compatibility if required.
- Provision one 3BC agent identity with minimum required scopes and `allowedSystems`.
- Script an end-to-end wallet journey demonstration showing tool results, `audit_logs` entries, and immediate revocation.

---

## Phase 5: Remaining Tools & Systems (19 Total Tools)

Build each group only when its approved evidence source exists:
- **Code** (needs read-only repo copies): `list_repositories`, `read_source_file` (repo allowlist, block path traversal / `.env` / key files, redact secrets including in history).
- **Design** (needs approved docs/exports): `get_system_architecture`, `get_api_specification`, `get_database_schema` (structure only, no rows).
- **Assurance** (needs sanitised reports): `get_security_summary`, `get_audit_evidence`, `get_incident_action_status`.
- **Operations** (needs release/test/reconciliation exports): `get_release_status`, `get_synthetic_transaction` (read existing runs only, never start one), `get_reconciliation_report`.
- Complete `NEC-01`..`NEC-15` and partner inventories (starting with Roots Finance).

---

## Phase 6: Assessment & Acceptance

- Trace journeys `J1`–`J13` (prioritising NEC KYC approval, Roots account creation, Roots KYC, wallet activation).
- Assemble acceptance evidence package (inventories, readable approved code, architecture, test evidence, partner status, individual audit, rejected writes, immediate revocation, independent security & QA review, CTO sign-off).
