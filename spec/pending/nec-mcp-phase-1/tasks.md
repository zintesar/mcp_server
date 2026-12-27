V# Task List: NEC MCP Server Phase 1 (Read-Only NestJS Pilot)

> [!IMPORTANT]
> Stop after each step, report what was and wasn't verified, and wait for approval before starting the next step.

## 1. Step 1: Clean Starter
- [ ] Initialize a fresh git repository without copying `.env`, `ssl/`, `logs/`, `sample_db/`, `dist/`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, or old `.git/` *(legacy artifacts removed; `.git/` is read-only in this sandbox so fresh `git init` must be done outside)*
- [x] Remove legacy feature modules: `src/modules/auth/`, `src/modules/user/`, `src/modules/apifetch/`, `src/modules/email-send/`, and any `telegraphic-transfer` references
- [x] Remove `src/config/kafka/`, `src/config/redis/`, `src/helpers/cipher.ts`, `src/helpers/interceptor.ts`, `src/helpers/responseHelper.ts`, `locales/`, and `ssl/`
- [x] Remove `src/middleware/guards/AuthModuleGuard.ts`, `src/middleware/guards/JwtAuthGuard.ts`, `src/dto/auth.dto.ts`, `src/dto/user.dto.ts`, `src/models/user.model.ts`, and `i18n-2` / Swagger setup from `src/main.ts` and `src/app.module.ts`
- [x] Prune unused dependencies from `package.json` (including `tedious`, `bcryptjs`, `kafkajs`, `ioredis`, `nestjs-redis`, `redis`, `i18n-2`, `@nestjs/swagger`, `swagger-ui-express`, `@nestjs/passport`, `passport*`, `@nestjs/jwt`, `jsonwebtoken`, `@nestjs/axios`, `axios`, `@nestjs/microservices`, `@nestjs/platform-fastify`) and regenerate single `package-lock.json`
- [x] Create `.env.example` with variable names only; update `.gitignore` and add `.dockerignore` to ignore `.env`, keys, and certificates
- [x] Add startup configuration validation in `src/config/` + `ConfigModule.forRoot({ validate })` in `src/app.module.ts` so missing required env vars fail fast
- [x] Remove hardcoded SSL passphrase/certs from `src/main.ts` (TLS terminates at reverse proxy) and restrict CORS to configured `CORS_ALLOWED_ORIGINS`
- [x] Update `src/middleware/loggerMiddleware.ts` and `src/config/winstonLog.ts` to never log request bodies or `Authorization` headers
- [x] Update `src/config/database/database.config.ts` to remove `decrypt()` calls and stop interpolating SQL bind values in `sequelizeLogging`
- [x] Update `Dockerfile` to Node 24, `npm ci`, non-root `node` user, and no `.env` or `ssl/` copied into the image
- [x] Fix Jest (`package.json`, `test/jest-e2e.json`) and TypeScript (`tsconfig.json`, `tsconfig.build.json`) configs; update `README.md` and `PROJECT_CONTEXT.md`
- [x] Verify Step 1: run `npm ci`, `npm run build`, `npm run lint`, `npm test`, secret scan, and `npm audit` (fix or document findings)

## 2. Step 2: MCP Endpoint
- [x] Check current documentation for `@nestjs/mcp`, `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and `zod`, then install them
- [x] Configure `/mcp` Streamable HTTP endpoint (protocol `2026-07-28`) in `src/modules/mcp/` and bind server to `127.0.0.1` (`localhost`) until Step 3 is approved
- [x] Implement read-only `list_systems` MCP tool returning `NEC-01` (mobile app), `NEC-03` (admin portal), and `NEC-07` (wallet) as `hosted access only`, and remaining `NEC-01`..`NEC-15` entries as `not yet assessed`
- [x] Verify Step 2: add `test/mcp.e2e-spec.ts` using `@modelcontextprotocol/client` to list tools and call `list_systems`, and confirm it passes

## 3. Step 3: Security
- [x] Implement `auth.verifier` (`src/modules/security/auth-verifier.service.ts`) to verify external IdP (Keycloak) JWT signature, `iss`, `aud`, `exp`, and `<= 15m` token lifetime
- [x] Implement per-agent identity, tool-level scopes, and allowed `system_id` enforcement (deny by default) in `src/modules/security/policy.service.ts`
- [x] Add per-request agent revocation check and global kill-switch (`MCP_BLOCK_ALL_AGENTS`)
- [x] Add per-agent in-memory rate limiter
- [x] Add `AuditLogModel` (`src/models/audit-log.model.ts`) and `AuditService` (`src/modules/audit/audit.service.ts`) to record `agent`, `tool`, `system`, `decision`, and `time` for every allowed or denied call
- [x] Enforce fail-closed behavior: if authentication or audit logging fails, return no data
- [x] Verify Step 3: add security tests covering missing token, expired token, >15m token, wrong audience, missing scope/disallowed system, revoked agent, kill switch, rate limit, and audit logging on every attempt

## 4. Step 4: Evidence Tools
- [x] Add Sequelize models `EvidenceDefectModel`, `EvidenceUatCaseModel`, and `EvidenceTestRunModel` in `src/models/` with `source` and `recorded_at` fields
- [x] Add SQL Server role/permission SQL setup (`db/mssql-setup.sql`) granting `nec_mcp_server` `SELECT`-only on evidence tables & `revoked_agents` and `INSERT`-only on `audit_logs`
- [x] Build standalone import CLI (`src/cli/import-evidence.ts`) to parse JSON/CSV test records, validate with `zod`, reject likely PII or secrets, and load into DB (with `--reviewed-by <name>` human review gate)
- [x] Implement paginated read-only MCP tools in `src/modules/evidence/`: `list_open_defects(system_id?, severity?)`, `get_uat_status(system_id)`, and `get_test_results(system_id)`
- [x] Ensure every evidence result includes `source` and `recorded_at`, and missing data returns `not_available` (never an empty list)
- [ ] Verify Step 4: add contract tests for all three tools, importer PII/secret rejection tests, and SQL Server permission tests (`test/mssql-permissions.e2e-spec.ts`) confirming `nec_mcp_server` cannot modify evidence *(SQLite contract/importer tests pass; `test/mssql-permissions.e2e-spec.ts` skipped until `TEST_MSSQL_ADMIN_URL` is provided)*
