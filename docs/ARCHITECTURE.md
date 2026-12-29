# NEC MCP Server — Architecture

## Overview
The `nec-mcp-server` is a read-only NestJS 12 (`@nestjs/mcp`) Model Context Protocol server running on Node 24. It exposes a Streamable HTTP `/mcp` endpoint for authorized AI agents to query NEC evidence and sanitized UAT Admin Service data.

## Request & Security Flow
```
MCP Client (Streamable HTTP POST /mcp)
  │
  ├─► AuthVerifierService (OIDC JWT: signature via JWKS/PEM, iss, aud, exp/nbf, <= 15m TTL, agent ID)
  │     └─ 401 -> McpAuditMiddleware records agent_id = "unverified", decision = "deny"
  │
  ├─► McpAuditMiddleware (wraps /mcp response; audits HTTP errors & protocol rejections)
  │
  ├─► McpSecurityGuard (runs on every @Tool call)
  │     ├─ RateLimiterService (per-agent sliding window)
  │     ├─ PolicyService.isKillSwitchActive() (env override + DB mcp_controls.block_all_agents; fail-closed)
  │     ├─ PolicyService.isAgentRevoked() (env + DB revoked_agents)
  │     ├─ PolicyService.authorizeToolCall() (deny-by-default, expires_at, allowedTools, scopes, allowedSystems)
  │     └─ AuditService.record() -> INSERT into audit_logs (fail-closed) -> AlertingService.evaluate()
  │
  └─► Read-Only Tool Handler (all tools annotated readOnlyHint: true, destructiveHint: false)
        ├─ McpToolsService (src/modules/mcp/): list_systems
        ├─ EvidenceToolsService (src/modules/evidence/): list_open_defects, get_uat_status, get_test_results
        └─ UatAdminToolsService (src/modules/uat-admin/): get_service_health, list_partners, get_partner_status, get_sanitised_logs
```

## Module Breakdown
- **Bootstrap & Validation (`src/main.ts`, `src/app.module.ts`, `src/config/env.validation.ts`):**
  - Fails fast on startup if environment variables are invalid for the active `NODE_ENV` (`development`, `test`, `uat`, `production`).
  - Exposes `GET /health` (`src/app.controller.ts`, `src/app.service.ts`) reporting database connectivity and kill-switch state without exposing hostnames or credentials.
- **Database (`src/config/database/`, `db/mssql-setup.sql`):**
  - Microsoft SQL Server (`tedious`) for `uat` and `production` with least-privilege `nec_mcp_server` and `nec_mcp_importer` roles.
  - SQLite (`sqlite3`) for `development` (`npm run db:init`) and `:memory:` tests only (refused in `uat` and `production`).
- **Logging (`src/config/winstonLog.ts`, `src/middleware/loggerMiddleware.ts`):**
  - Console + rotating `logs/` files + optional HTTP forwarding (`LOG_FORWARD_URL`).
  - Sequelize SQL logging is disabled (`logging: false`); request bodies and `Authorization` headers are never logged.
- **UAT Admin Integration (`src/modules/uat-admin/`):**
  - `UatAdminClient` authenticates via `POST /auth/mcp-token` (90-day upstream token cached in memory, refreshed before expiry or on `401`), enforces `UAT_ADMIN_GET_ALLOWLIST`, request timeout, and response byte cap.
  - `uat-admin.sanitizer.ts` applies strict field allowlisting and scrubs emails, JWTs, and URLs before returning data to MCP callers.
