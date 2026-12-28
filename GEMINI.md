# Repository Guide (`nec-mcp-server`)

Read-only Model Context Protocol (MCP) server (Phase 1 pilot) built with NestJS (`^12.7.3`), `@nestjs/mcp` (`^1.1.0`), TypeScript, and Node 24.

## Architecture & Conventions
- **MCP Endpoint**: `/mcp` served over Streamable HTTP via `@nestjs/mcp` (`src/modules/mcp/mcp.module.ts`), with configurable `HOST` (`src/main.ts`) and `MCP_ALLOWED_HOSTS`.
- **Startup Validation**: `ConfigModule.forRoot({ validate: validateEnv })` (`src/config/env.validation.ts`) fails fast on missing or invalid env vars.
- **Security & Audit**:
  - `AuthVerifierService` (`src/modules/security/auth-verifier.service.ts`) verifies external OIDC/Keycloak bearer JWTs (signature, `iss`, `aud`, `exp`/`nbf`, `<= 15m` lifetime, distinct agent identity).
  - `PolicyService` (`src/modules/security/policy.service.ts`) enforces deny-by-default tool scopes and `allowedSystems` (including when `system_id` is omitted), per-request revocation (`revoked_agents` / `MCP_REVOKED_AGENTS`), and the emergency disconnect switch (`mcp_controls.block_all_agents` + `MCP_BLOCK_ALL_AGENTS` override, checked on every `/mcp` request, fail-closed if unreadable).
  - `AuditService` (`src/modules/audit/audit.service.ts`) writes to `audit_logs` using `INSERT`-only SQL (no `OUTPUT`/`RETURNING`) and fails closed if audit persistence fails.
- **Logging**: `LoggerMiddleware` (`src/middleware/loggerMiddleware.ts`) and `winstonLog.ts` log to console and rotating `logs/` files only (no database logging; Sequelize `logging: false`); request bodies and `Authorization` headers are never logged.
- **Database**: Microsoft SQL Server (`mssql` / `tedious`) in UAT/production (`db/mssql-setup.sql` with least-privilege `nec_mcp_server` and `nec_mcp_importer` users); SQLite for local dev (`npm run db:init`) and `:memory:` tests (refused in `production`).
- **Evidence & Importer**: Read-only tools (`list_open_defects`, `get_uat_status`, `get_test_results`) in `src/modules/evidence/` and sanitized JSON/CSV import CLI in `src/cli/import-evidence.ts`.

## Common Commands
- `npm run build` / `npm run lint` / `npm test` / `npm run test:e2e`
- `npm run db:init` / `npm run import:evidence -- --type <defects|uat|test_runs> --file <path> --reviewed-by "<name>"`
