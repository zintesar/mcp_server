export interface AgentPolicy {
  allowedTools: string[];
  allowedSystems: string[];
  scopes?: string[];
  expires_at?: string;
}

export const MCP_AUDITED_SYMBOL = Symbol('mcp_audited');

export interface McpRequestWithAudit {
  [MCP_AUDITED_SYMBOL]?: boolean;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  method: string;
}
