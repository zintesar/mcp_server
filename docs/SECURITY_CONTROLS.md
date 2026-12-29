# NEC MCP Server — Security Controls

## 1. Authentication (`AuthVerifierService`)
- Verifies incoming bearer JWTs using `jose`: signature, `iss` (`OIDC_ISSUER`), `aud` (`OIDC_AUDIENCE` or `MCP_RESOURCE_URI`), `exp`/`nbf` (`clockTolerance: 0`), distinct agent identity (`azp`, `client_id`, or `sub`), and maximum token lifetime (`<= 900s` / 15 minutes).
- **UAT/Production JWKS Enforcement:** When `NODE_ENV` is `uat` or `production`, `OIDC_JWKS_URI` is required and `OIDC_PUBLIC_KEY_PEM` is rejected at both startup (`env.validation.ts`) and runtime (`AuthVerifierService.getKeyResolver()`).

## 2. Authorization & Grant Expiry (`PolicyService`, `McpSecurityGuard`)
- **Deny-by-default:** Agents without an explicit entry in `MCP_AGENT_POLICIES` are denied (`deny_by_default_no_policy`).
- **Tool, Scope & System Scoping:** Enforces `allowedTools`, `scopes`, and `allowedSystems` (including when `system_id` is omitted from tool input).
- **Grant Expiry (`expires_at`):** Policies may specify an ISO 8601 `expires_at` timestamp. Expired grants (`policy_grant_expired`) and invalid timestamps (`policy_grant_invalid_expiry`) are denied and audited.
- **Rate Limiting:** `RateLimiterService` enforces per-agent request limits (`MCP_RATE_LIMIT_MAX`, `MCP_RATE_LIMIT_WINDOW_MS`).

## 3. Revocation & Emergency Disconnect
- **Per-agent live revocation:** Checked on every request against `MCP_REVOKED_AGENTS` and the `revoked_agents` table (`agent_revoked`).
- **Global kill switch:** Checked on every `/mcp` request (including `tools/list`) against `MCP_BLOCK_ALL_AGENTS` and `mcp_controls.block_all_agents` (`global_kill_switch_active`). If `mcp_controls` cannot be read, access fails closed.

## 4. Fail-Closed Audit & Alerting (`AuditService`, `AlertingService`)
- Every `/mcp` call (allowed or denied) is written to `audit_logs` via `INSERT`-only SQL (no `OUTPUT`/`RETURNING`).
- If audit persistence fails, the request fails closed and returns no data.
- Unverified tokens are recorded as `agent_id = "unverified"` (claims from unverified tokens are never trusted).
- `AlertingService` emits `SecurityAlert` logs and optional webhook notifications (`ALERT_WEBHOOK_URL`) on `kill_switch_triggered` or `repeated_denials` (`ALERT_DENIAL_THRESHOLD` within `ALERT_DENIAL_WINDOW_MS`).

## 5. Upstream UAT Admin Protection & Database Least Privilege
- **UAT Admin Client:** Strict `GET`-only path allowlist (`UAT_ADMIN_GET_ALLOWLIST`), timeout (`UAT_ADMIN_TIMEOUT_MS`), response byte cap (`UAT_ADMIN_MAX_RESPONSE_BYTES`), and field-allowlist sanitizer (`uat-admin.sanitizer.ts`).
- **SQL Server (`db/mssql-setup.sql`):** `nec_mcp_server` has `SELECT` on evidence tables, `revoked_agents`, and `mcp_controls`, and `INSERT`-only on `audit_logs` (no `SELECT`/`UPDATE`/`DELETE` on `audit_logs`).
