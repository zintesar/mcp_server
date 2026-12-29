# NEC MCP Server (Phase 1 Pilot)

Secure, read-only NestJS MCP server covering the NEC Digital wallet app (`NEC-07`), mobile app (`NEC-01`), and admin portal (`NEC-03`).

> [!NOTE]
> This is a Phase 1 pilot. There is no NEC live system or source code access yet; all data is clearly marked sample/recorded evidence.

## Stack
- Node 24, NestJS 12, TypeScript
- `@nestjs/mcp`, `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, `zod`
- Microsoft SQL Server (`tedious`) for UAT/production; SQLite (`sqlite3`) for local development and tests only (`sqlite` is refused when `NODE_ENV=production`)
- Winston logging (`nest-winston`, console and rotating `logs/` files only; Sequelize SQL logging disabled)
- Jest + Supertest

## Configuration
Copy `.env.example` to `.env` and populate all required values. Startup fails fast if required variables are missing (`src/config/env.validation.ts`).
- `HOST` and `PORT` control the bind address and port (`127.0.0.1` / `3000` by default).
- `MCP_ALLOWED_HOSTS` configures allowed `Host` header hostnames (`localhost,127.0.0.1,[::1]` by default).
- `DB_CONNECTION` accepts `mssql` or `sqlite` (refused in `production`).
- `DB_ENCRYPT` defaults to `true`; `DB_TRUST_SERVER_CERTIFICATE` defaults to `false` (set `true` only for local testing).
- `UAT_ADMIN_BASE_URL`, `UAT_ADMIN_TOKEN_PATH` (default `/auth/mcp-token`), `UAT_ADMIN_USERNAME`, `UAT_ADMIN_PASSWORD`, `UAT_ADMIN_TOKEN_VALIDITY_DAYS` (default `90`), and `UAT_ADMIN_SYSTEM_ID` (default `NEC-03`) configure the optional read-only UAT Admin Service client.
- TLS is terminated at the reverse proxy; the application does not load local SSL certificates or hardcoded passphrases.

For local SQLite development, initialize tables explicitly:
```bash
npm run db:init
```

## Security & Audit
- External OIDC/Keycloak bearer JWT verification (`src/modules/security/auth-verifier.service.ts`) validates signature, `iss`, `aud`, `exp`/`nbf`, distinct agent identity, and `<= 15m` token lifetime.
- Deny-by-default authorization (`src/modules/security/policy.service.ts`) enforces tool scopes, per-agent `allowedSystems` (including when `system_id` is omitted), per-request revocation (`revoked_agents` / `MCP_REVOKED_AGENTS`), and the emergency disconnect switch (`mcp_controls.block_all_agents` in DB + `MCP_BLOCK_ALL_AGENTS` env override).
- The emergency disconnect switch is checked on every `/mcp` request (including `tools/list`) without restarting the server; if the switch cannot be read, access is denied and audited. `nec_mcp_server` has `SELECT`-only permission on `mcp_controls`.
- Every `/mcp` call is audited in `audit_logs` via `INSERT`-only SQL (no `OUTPUT`/`RETURNING`) and fails closed if audit persistence fails. Unverified tokens are recorded as `unverified`.

### Emergency Disconnect (Admin SQL)
**SQL Server** (`nec_mcp` database, as DBA/admin):
```sql
-- Turn ON (block all agents immediately without restart)
UPDATE dbo.mcp_controls SET enabled = 1, updated_at = SYSDATETIMEOFFSET() WHERE control_key = N'block_all_agents';

-- Turn OFF (resume normal policy checks)
UPDATE dbo.mcp_controls SET enabled = 0, updated_at = SYSDATETIMEOFFSET() WHERE control_key = N'block_all_agents';
```

**SQLite** (local development):
```sql
-- Turn ON
INSERT INTO mcp_controls (control_key, enabled, updated_at)
VALUES ('block_all_agents', 1, CURRENT_TIMESTAMP)
ON CONFLICT(control_key) DO UPDATE SET enabled = 1, updated_at = CURRENT_TIMESTAMP;

-- Turn OFF
UPDATE mcp_controls SET enabled = 0, updated_at = CURRENT_TIMESTAMP WHERE control_key = 'block_all_agents';
```

## UAT Admin Service Integration (Phase 2)
- `src/modules/uat-admin/` provides a strict `GET`-only client (`UatAdminClient`) with an explicit path allowlist (`UAT_ADMIN_GET_ALLOWLIST`), 90-day bearer token caching via `POST /auth/mcp-token`, request timeout (`UAT_ADMIN_TIMEOUT_MS`), and response size cap (`UAT_ADMIN_MAX_RESPONSE_BYTES`).
- Responses are scrubbed through `uat-admin.sanitizer.ts` (field allowlisting; strips `config_json`, `active_flow`, `credentials`, `vault_path`, emails, `api_url`, `ref_id`, and request/response bodies).
- Read-only MCP tools exposed (scoped to `UAT_ADMIN_SYSTEM_ID`, default `NEC-03`):
  - `get_service_health` (returns `not_available` until an upstream `/health` endpoint is added)
  - `list_partners` (`/payout-connectors`, paginated)
  - `get_partner_status` (`/payout-connectors/:id` + `/payout-connectors/:id/cache-status`)
  - `get_sanitised_logs` (`/gateway-logs`, or `/banking-providers/api-logs` for `Roots`)

## Evidence Importer & Known Limitations
Import human-reviewed JSON or CSV evidence files:
```bash
npm run import:evidence -- --type <defects|uat|test_runs> --file <path> --reviewed-by "<reviewer-name>"
```
- The importer validates schemas with `zod` and rejects likely PII/secrets (emails, phone numbers, SSNs, passport numbers, card/account numbers, JWTs, PEM keys, credential/PIN/OTP phrases, embedded URL/DB credentials, and known cloud/API key prefixes).
- Exact evidence ID formats `UAT-YYYYMMDD-NNNN`, `TR-YYYYMMDD-NNN`, and `DEF-YYYYMMDD-NNN` are exempt from numeric pattern matching, while PII/secrets alongside them are still rejected.
- **Known limitation**: Customer names cannot be detected reliably by pattern matching. A person must review each file before import and pass `--reviewed-by <name>`.

## SQL Server Setup & Permission Tests
Provision tables and least-privilege users using `db/mssql-setup.sql` (`nec_mcp_server` has `SELECT` on evidence tables and `revoked_agents` and `INSERT`-only on `audit_logs`; passwords are set by a DBA).
To run the SQL Server permission tests against an empty test database (the database name must contain `test`):
```bash
TEST_MSSQL_ADMIN_URL=mssql://<admin_user>:<admin_pass>@127.0.0.1:1433/nec_mcp_test DB_TRUST_SERVER_CERTIFICATE=true npm run test:e2e -- test/mssql-permissions.e2e-spec.ts
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Security Controls](docs/SECURITY_CONTROLS.md)
- [Agent Onboarding](docs/AGENT_ONBOARDING.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Admin Service Endpoint Report](docs/ADMIN_ENDPOINT_REPORT.md)

## Scripts
```bash
npm ci
npm run build
npm run lint
npm test
npm run test:e2e
npm run db:init
```
