# Project Context: `nec-mcp-server`

## Overview
Read-only NestJS (`^12.7.3`) + `@nestjs/mcp` (`^1.1.0`) + TypeScript (`^6.0.0`) MCP server targeting Node 24 (`Dockerfile`), serving the Phase 1 pilot for `NEC-01` (mobile app), `NEC-03` (admin portal), and `NEC-07` (digital wallet).

## Path Aliases (`tsconfig.json`)
- `@config/*` -> `./src/config/*`
- `@middleware/*` -> `./src/middleware/*`
- `@models` / `@models/*` -> `./src/models/*`

## Core Subsystems
- **Configuration Validation** (`src/config/env.validation.ts`): Validates `NODE_ENV`, `PORT`, `HOST`, `CORS_ALLOWED_ORIGINS`, `DB_CONNECTION`, `MCP_RESOURCE_URI`, `OIDC_ISSUER`, and optional OIDC/MCP settings at startup via `ConfigModule.forRoot({ validate: validateEnv })`.
- **Database** (`src/config/database/`): Sequelize (`sequelize-typescript`) supporting `mssql` (`tedious`, `db/mssql-setup.sql` with least-privilege `nec_mcp_server` and `nec_mcp_importer` users) for UAT/production and `sqlite` (local dev via `npm run db:init` and `:memory:` tests; refused in `production`). Sequelize SQL logging is disabled (`logging: false`).
- **Logging** (`src/config/winstonLog.ts`, `src/middleware/loggerMiddleware.ts`): Winston console and rotating `logs/` file transports (file transports disabled when `NODE_ENV=test`; no database logging). Request bodies and `Authorization` headers are never logged.
- **MCP Endpoint & Tools** (`src/modules/mcp/`, `src/modules/evidence/`): Streamable HTTP `/mcp` with `list_systems`, `list_open_defects`, `get_uat_status`, and `get_test_results` (all read-only, paginated, scoped to `allowedSystems`, returning `not_available` when missing).
- **Security & Audit** (`src/modules/security/`, `src/modules/audit/`): External OIDC/JWKS bearer token verification (`<= 15m` TTL), deny-by-default tool & `system_id` policy, per-request revocation, DB-backed emergency disconnect (`mcp_controls.block_all_agents`, checked on every `/mcp` request including `tools/list`, fail-closed on read error) plus `MCP_BLOCK_ALL_AGENTS` override, in-memory rate limiter, and fail-closed `INSERT`-only `audit_logs` persistence.
- **Evidence Importer** (`src/cli/import-evidence.ts`, `src/cli/evidence-importer.ts`): Standalone JSON/CSV CLI with `zod` validation, `--reviewed-by <name>` requirement, and regex-based PII/secret rejection (cannot reliably detect arbitrary customer names).
