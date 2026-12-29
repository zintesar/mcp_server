# NEC MCP Server — Known Limitations

1. **Upstream Service Health Endpoint (`get_service_health`):**
   - As documented in `docs/ADMIN_ENDPOINT_REPORT.md`, the UAT Admin Service does not yet expose a real health endpoint (`GET /necdbweb` returns static `'Hello World!'`).
   - `get_service_health` currently returns `status: "not_available"` (`reason: "health_endpoint_not_implemented_on_admin_service"`) until `GET /necdbweb/health` is added upstream.

2. **Upstream Admin Service Token Scope (`POST /necdbweb/auth/mcp-token`):**
   - The Admin Service's `mcp-token` endpoint currently issues a full admin JWT (`token_type: "mcp"`) without upstream role-based restrictions on `JwtAuthGuard` routes, and locks the account permanently after 3 failed password attempts (`docs/ADMIN_ENDPOINT_REPORT.md`, Section 7).
   - **Mitigation:** The MCP server enforces a strict `GET`-only path allowlist (`UAT_ADMIN_GET_ALLOWLIST`), never exposes mutating methods, and strips sensitive fields in `uat-admin.sanitizer.ts`. Upstream least-privilege role scoping should still be added by the Admin Service owner before UAT sign-off.

3. **Evidence Importer PII Detection (`src/cli/import-evidence.ts`):**
   - Regex-based filtering catches emails, phone numbers, SSNs, passport numbers, card/account numbers, JWTs, PEM keys, and credential phrases, but **cannot reliably detect customer names**.
   - Every imported file must be human-reviewed and passed with `--reviewed-by "<name>"`.

4. **In-Memory Rate Limiter & Denial Alert Window:**
   - `RateLimiterService` and `AlertingService` maintain sliding-window counters in memory per Node process. If multiple replicas are deployed behind a load balancer, limits/thresholds apply per instance rather than globally.

5. **Infrastructure-Dependent Verification Remaining:**
   - `test/mssql-permissions.e2e-spec.ts` (SQL Server least-privilege & `agent_revoked` E2E proof) and Node 24 Docker image build/smoke-test require a disposable SQL Server test instance and container runtime.

6. **Pilot System Scope:**
   - Only `NEC-01`, `NEC-03`, and `NEC-07` are in pilot scope (`src/modules/mcp/systems.registry.ts`); `NEC-02`, `NEC-04`–`NEC-06`, and `NEC-08`–`NEC-15` remain `not yet assessed` sample placeholders.
