# NEC MCP Server — Agent Onboarding Guide

## 1. Provision Agent Identity in Company IdP (OIDC / Keycloak)
1. Create a confidential client (e.g. `agent-3bc-pilot`) using `client_credentials` (or approved OAuth flow).
2. Configure **Access Token Lifespan** to **<= 15 minutes** (recommended: `5 minutes` / `300s`). Tokens with `exp - iat > 900s` are rejected.
3. Add an **Audience (`aud`) mapper** so tokens include `MCP_RESOURCE_URI` (or `OIDC_AUDIENCE`).
4. Assign the `mcp:read` scope as a default scope.
5. Ensure the token includes a stable agent identifier (`azp`, `client_id`, or `sub`) matching the key in `MCP_AGENT_POLICIES`.

## 2. Configure Agent Policy (`MCP_AGENT_POLICIES`)
Add a least-privilege policy entry with an `expires_at` grant expiry date:
```json
{
  "agent-3bc-pilot": {
    "allowedTools": [
      "list_systems",
      "list_partners",
      "get_partner_status",
      "get_sanitised_logs"
    ],
    "allowedSystems": ["NEC-03"],
    "scopes": ["mcp:read"],
    "expires_at": "2027-03-31T23:59:59Z"
  }
}
```

## 3. Connect the MCP Client
- **Transport:** Streamable HTTP (`POST /mcp`)
- **URL:** `https://<mcp-host>/mcp` (must match `MCP_RESOURCE_URI` origin)
- **Header:** `Authorization: Bearer <short-lived-oidc-jwt>`
- **Health Check:** `GET /health` returns `{ status: "ok", database: "up", kill_switch: "inactive" }`.

## 4. Offboarding / Emergency Revocation
- **Single agent:** Insert the `agent_id` into `revoked_agents` (or add to `MCP_REVOKED_AGENTS`). Takes effect immediately on the next request without restart.
- **All agents (emergency disconnect):** Set `mcp_controls.block_all_agents` (`enabled = 1`) in SQL Server (or `MCP_BLOCK_ALL_AGENTS=true`). Takes effect immediately on all `/mcp` requests including `tools/list`.
