# Plan: NEC MCP Server Phase 1 (Read-Only NestJS Pilot)

Turn the `nestjs_core` template into a secure, read-only Model Context Protocol (MCP) server for the NEC Digital wallet app (`NEC-07`), mobile app (`NEC-01`), and admin portal (`NEC-03`), built in four gated steps: (1) clean starter repository, (2) `/mcp` Streamable HTTP endpoint with `list_systems`, (3) external OIDC/JWT verification, agent RBAC, revocation, rate limiting, and audit logging, and (4) read-only evidence tools backed by a separate sanitized import CLI and least-privilege PostgreSQL permissions (with SQLite for local tests only).

---

## 1. Prerequisites & Configuration (Step 1: Clean Starter)

- **Repository & Hygiene**:
  - Initialize a fresh git repository without copying `.env`, `ssl/`, `logs/`, `sample_db/`, `dist/`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, or `.git/`.
  - Keep a single lockfile (`package-lock.json` via `npm`) and Node 24 runtime.
  - Update `.gitignore` and add `.dockerignore` to exclude `.env`, `.env.*` (except `.env.example`), `*.key`, `*.pem`, `*.crt`, `*.p12`, `logs/`, `dist/`, `sample_db/`, and `coverage/`.
- **Removals**:
  - Remove `src/modules/auth/`, `src/modules/user/`, `src/modules/apifetch/`, `src/modules/email-send/`, and any `telegraphic-transfer` references.
  - Remove `src/config/kafka/`, `src/config/redis/`, `src/helpers/cipher.ts`, `src/helpers/interceptor.ts`, `src/helpers/responseHelper.ts`, `locales/`, `ssl/`.
  - Remove `src/middleware/guards/AuthModuleGuard.ts`, `src/middleware/guards/JwtAuthGuard.ts`, `src/dto/auth.dto.ts`, `src/dto/user.dto.ts`, `src/models/user.model.ts`, and `i18n-2` / Swagger setup in `src/main.ts`.
  - Prune unused dependencies from `package.json`: `kafkajs`, `ioredis`, `nestjs-redis`, `redis`, `i18n-2`, `@nestjs/swagger`, `swagger-ui-express`, `@nestjs/passport`, `passport`, `passport-jwt`, `passport-local`, `@nestjs/jwt`, `jsonwebtoken`, `bcryptjs`, `tedious`, `@nestjs/axios`, `axios`, `@nestjs/microservices`, `@nestjs/platform-fastify`, and corresponding `@types/*`.
- **Configuration & Startup Validation**:
  - Add `.env.example` with variable names only (no secrets or default credentials).
  - Configure `ConfigModule.forRoot({ isGlobal: true, validate })` in `src/app.module.ts` using `zod` (or `class-validator`) to validate required env vars at startup and fail fast if missing or invalid (e.g., `NODE_ENV`, `PORT`, `HOST`, `CORS_ALLOWED_ORIGINS`, `DB_CONNECTION`, Postgres/SQLite vars, and in Step 3 OIDC/JWKS/issuer/audience/kill-switch vars).
- **Security Hardening in Bootstrap & Logging**:
  - Update `src/main.ts`: remove hardcoded SSL passphrase/certs (TLS terminates at reverse proxy), remove global `bsapi` prefix if `/mcp` is served at root (or configure cleanly), restrict CORS via `app.enableCors({ origin: allowedOrigins })` (no open CORS).
  - Update `src/middleware/loggerMiddleware.ts` and `src/config/winstonLog.ts`: never log request bodies (`requestBodyLog(body)` removed) or `Authorization` headers.
  - Update `src/config/database/database.config.ts`: remove `decrypt()` calls and remove `queryObject.bind` placeholder substitution in `sequelizeLogging` so SQL parameter values are never logged.
- **Container & Docs**:
  - Update `Dockerfile` to `node:24-alpine` (or `node:24-slim`), `npm ci`, non-root user (`USER node`), and ensure no `.env` or `ssl/` is copied into the image.
  - Fix Jest (`package.json`, `test/jest-e2e.json`) and TypeScript (`tsconfig.json`, `tsconfig.build.json`) configuration; update `README.md` and `PROJECT_CONTEXT.md`.

---

## 2. MCP Endpoint (Step 2: `/mcp` & `list_systems`)

- **Dependencies**:
  - Install `@nestjs/mcp`, `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and `zod` (verify current package docs/APIs before implementation).
- **Transport & Binding (`src/main.ts`, `src/modules/mcp/`)**:
  - Expose `/mcp` over Streamable HTTP targeting MCP protocol version `2026-07-28`.
  - Bind HTTP server to `127.0.0.1` (`localhost`) by default until Step 3 security is approved.
- **Tool: `list_systems`**:
  - Register `list_systems` MCP tool returning `NEC-01` through `NEC-15` with deterministic sample-marked registry metadata:
    - `NEC-01` (mobile app), `NEC-03` (admin portal), `NEC-07` (wallet) -> status `hosted access only`
    - All other `NEC-01` to `NEC-15` entries -> status `not yet assessed`
  - Read-only; no external network calls or mutations.

---

## 3. Security, Auth Verification & Audit (Step 3)

- **Token Verification (`src/modules/security/auth-verifier.service.ts`)**:
  - Implement `auth.verifier` to validate bearer JWTs against an external OIDC provider (Keycloak JWKS endpoint / public key): verify signature, `iss` (issuer), `aud` (audience), `exp`/`nbf`, and enforce max token lifetime (`exp - iat <= 900` seconds / 15 minutes).
  - One distinct identity (`sub` / `azp` / `client_id`) per AI agent; reject missing, malformed, expired, or wrong-audience tokens.
- **Authorization, Revocation & Kill Switch (`src/modules/security/policy.service.ts`)**:
  - Enforce deny-by-default policy mapping each agent identity to allowed MCP tool scopes and allowed `system_id` values.
  - Check agent revocation status on every request (backed by DB/config store) and check a global kill-switch flag (`MCP_BLOCK_ALL_AGENTS=true`) that blocks all agents immediately.
- **Rate Limiting**:
  - Per-agent in-memory rate limiter (configurable window and max requests per agent) returning `429` / MCP error on limit exceeded.
- **Audit Logging (`src/models/audit-log.model.ts`, `src/modules/audit/audit.service.ts`)**:
  - Persist an audit record for every MCP call (allowed or denied) containing: `agent_id`, `tool_name`, `system_id` (if applicable), `decision` (`allow` | `deny`), `reason`, and `timestamp`.
  - **Fail-closed guarantee**: if authentication or audit persistence fails, return no data.

---

## 4. Evidence Data Model, Import CLI & Read-Only Tools (Step 4)

- **Database Models (`src/models/`)**:
  - `EvidenceDefectModel` (`evidence_defects`): `id`, `system_id`, `severity`, `title`, `status`, `description`, `source`, `recorded_at`, `created_at` (indexed on `system_id`, `status`, `severity`).
  - `EvidenceUatCaseModel` (`evidence_uat_cases`): `id`, `system_id`, `case_key`, `title`, `status`, `evidence_ref`, `source`, `recorded_at`, `created_at` (indexed on `system_id`, `status`).
  - `EvidenceTestRunModel` (`evidence_test_runs`): `id`, `system_id`, `suite_name`, `status`, `passed_count`, `failed_count`, `skipped_count`, `evidence_ref`, `source`, `recorded_at`, `created_at` (indexed on `system_id`, `recorded_at`).
  - > [!NOTE]
    > A PostgreSQL migration / role setup script is required so the runtime DB user has `SELECT` only on evidence tables (`evidence_defects`, `evidence_uat_cases`, `evidence_test_runs`) and `INSERT` only on `audit_logs` (no `INSERT`/`UPDATE`/`DELETE` on evidence tables).
- **Evidence Import CLI (`src/cli/import-evidence.ts`)**:
  - Standalone CLI command to parse human-recorded JSON or CSV files from portal/app testing.
  - Validate schema with `zod`, reject records matching likely PII/secret patterns (emails, phone numbers, JWTs, private keys, passwords, card/account numbers), mark clearly as sample/recorded evidence with `source` and `recorded_at`, and load into the database using an importer DB role.
- **Read-Only MCP Evidence Tools (`src/modules/evidence/`)**:
  - `list_open_defects(system_id?, severity?, cursor?, limit?)`: returns paginated unresolved defects; returns `not_available` (never an empty list) when no matching data exists.
  - `get_uat_status(system_id, cursor?, limit?)`: returns paginated UAT cases, status, and evidence reference; returns `not_available` when missing.
  - `get_test_results(system_id, cursor?, limit?)`: returns paginated recorded test runs; returns `not_available` when missing.
  - Every item includes `source` and `recorded_at`.

---

## 5. Verification Plan

- **Step 1**: `npm ci`, `npm run build`, `npm run lint`, `npm test`, secret scan (verify no keys/passwords/`.env` in git), and `npm audit` (fix or document findings).
- **Step 2**: E2E test (`test/mcp.e2e-spec.ts`) using `@modelcontextprotocol/client` over Streamable HTTP connecting to `/mcp`, listing tools, and calling `list_systems`.
- **Step 3**: Security integration/unit tests verifying rejection + audit log creation for: missing token, expired token, token >15m lifetime, wrong audience, wrong issuer, missing scope/disallowed system, revoked agent, global kill switch, rate limit exceeded, and audit-failure fail-closed behavior.
- **Step 4**: Contract tests for `list_open_defects`, `get_uat_status`, `get_test_results` (including `source`, `recorded_at`, pagination, and `not_available` behavior), importer PII/secret rejection tests, and a PostgreSQL permission test verifying the server DB role cannot `INSERT`/`UPDATE`/`DELETE` evidence tables.
