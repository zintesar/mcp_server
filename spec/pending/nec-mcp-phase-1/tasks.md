# Task List: NEC MCP Server (Master Plan)

> [!IMPORTANT]
> Work on one phase at a time, only the one requested. Stop after each phase, report files changed, tests run, results, and anything not verified, and wait for approval.

## Phase 1: Finish the Core
- [ ] Initialize a fresh git repository outside the sandbox without copying legacy `.env`, `ssl/`, `logs/`, `sample_db/`, `dist/`, or old `.git/` *(human task)*
- [x] Clean NestJS 12 / TypeScript / Node 24 starter, startup env validation (`src/config/env.validation.ts`), CORS allowlist, non-root `Dockerfile`, and console/file-only Winston logging (Sequelize `logging: false`)
- [x] Configure `/mcp` Streamable HTTP endpoint (`src/modules/mcp/mcp.module.ts`) with configurable `HOST` and `MCP_ALLOWED_HOSTS`, plus `list_systems` (`NEC-01`..`NEC-15` sample registry)
- [x] Implement external OIDC JWT verification (`<= 15m` TTL), deny-by-default tool/system scopes (including when `system_id` is omitted), per-request revocation (`revoked_agents`), rate limiting, and fail-closed `INSERT`-only `audit_logs` (no `OUTPUT`/`RETURNING`, unverified tokens recorded as `unverified`, denied calls never `authorized`)
- [x] Implement DB-backed emergency disconnect (`mcp_controls.block_all_agents` + `MCP_BLOCK_ALL_AGENTS` override) checked on every `/mcp` request including `tools/list`, failing closed if unreadable, with admin toggle docs in `README.md`
- [x] Implement SQLite (`db:init`) + SQL Server (`mssql`/`tedious`, `db/mssql-setup.sql`) config, sanitized JSON/CSV import CLI (`--reviewed-by <name>`), and read-only paginated evidence tools (`list_open_defects`, `get_uat_status`, `get_test_results`)
- [x] Verify unit tests (`npm test`) and SQLite E2E suites (`app`, `mcp`, `security`, `evidence`)
- [ ] Run `test/mssql-permissions.e2e-spec.ts` against a real SQL Server test database (`TEST_MSSQL_ADMIN_URL` containing `test`), verify on Node 24, and build the Docker image

## Phase 2: Connect the Admin Service (UAT) *(Blocked: needs UAT URL, read-only key, API description)*
- [ ] Build read-only UAT HTTP client with explicit `GET`-path allowlist, timeout, response size limit, env-only key (never logged), and strict field allowlisting
- [ ] Implement `get_service_health`, `list_partners`, `get_partner_status`, and `get_sanitised_logs` following all tool conventions
- [ ] Add unit, E2E (made-up responses), and path/method-denial tests, and update `README.md`

## Phase 3: UAT Readiness and Security
- [ ] Require company IdP JWKS (`OIDC_JWKS_URI`); disable static `OIDC_PUBLIC_KEY_PEM` outside `development`/`test`
- [ ] Separate `development`, `uat`, and `production` configuration profiles
- [ ] Add expiry dates to agent access grants
- [ ] Add `/health` endpoint, central logging integration, and denial alerts
- [ ] Add injection, secret leakage, write-attempt, and revocation tests; verify Docker image with reverse-proxy TLS
- [ ] Complete architecture, security controls, onboarding, and known-limitations documentation for independent review

## Phase 4: 3BC Pilot *(Blocked: needs written approval of tool list & NEC data rules)*
- [ ] Confirm 3BC MCP protocol version and sign-in method; add compatibility if needed
- [ ] Configure one 3BC agent identity with minimum required scopes and `allowedSystems`
- [ ] Script a wallet journey demonstration showing results, `audit_logs` entries, and immediate revocation

## Phase 5: Remaining Tools and Systems *(Build each only when approved evidence source exists)*
- [ ] Code tools (`list_repositories`, `read_source_file`) with repo allowlist, path-traversal/`.env`/key blocking, and secret redaction
- [ ] Design tools (`get_system_architecture`, `get_api_specification`, `get_database_schema` structure-only)
- [ ] Assurance tools (`get_security_summary`, `get_audit_evidence`, `get_incident_action_status`)
- [ ] Operations tools (`get_release_status`, `get_synthetic_transaction` read-only, `get_reconciliation_report`)
- [ ] Complete `NEC-01`..`NEC-15` and partner inventories (starting with Roots Finance)

## Phase 6: Assessment and Acceptance
- [ ] Trace journeys `J1`–`J13` (prioritising NEC KYC approval, Roots account creation, Roots KYC, wallet activation)
- [ ] Compile acceptance evidence package for independent security/QA review and CTO sign-off
