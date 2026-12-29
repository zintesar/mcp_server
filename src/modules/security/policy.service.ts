import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { McpControlModel } from '../../models/mcp-control.model';
import { RevokedAgentModel } from '../../models/revoked-agent.model';
import type { AgentPolicy } from './security.types';

export interface AuthorizationDecision {
  allowed: boolean;
  reason: string;
}

@Injectable()
export class PolicyService {
  private readonly runtimePolicies = new Map<string, AgentPolicy>();
  private readonly runtimeRevoked = new Set<string>();
  private runtimeKillSwitch: boolean | null = null;

  constructor(private readonly configService: ConfigService) {
    this.loadEnvPolicies();
  }

  private loadEnvPolicies(): void {
    const raw = this.configService.get<string>('MCP_AGENT_POLICIES');
    if (!raw) {
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Invalid JSON in MCP_AGENT_POLICIES');
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error('MCP_AGENT_POLICIES must be a JSON object');
    }

    for (const [agentId, policy] of Object.entries(parsed)) {
      if (
        typeof policy === 'object' &&
        policy !== null &&
        Array.isArray((policy as AgentPolicy).allowedTools) &&
        Array.isArray((policy as AgentPolicy).allowedSystems)
      ) {
        this.runtimePolicies.set(agentId, {
          allowedTools: [...(policy as AgentPolicy).allowedTools],
          allowedSystems: [...(policy as AgentPolicy).allowedSystems],
          scopes: Array.isArray((policy as AgentPolicy).scopes)
            ? [...((policy as AgentPolicy).scopes ?? [])]
            : undefined,
          expires_at:
            typeof (policy as AgentPolicy).expires_at === 'string'
              ? (policy as AgentPolicy).expires_at
              : undefined,
        });
      }
    }
  }

  setPolicy(agentId: string, policy: AgentPolicy): void {
    this.runtimePolicies.set(agentId, policy);
  }

  clearPolicies(): void {
    this.runtimePolicies.clear();
  }

  private checkPolicyExpiry(policy: AgentPolicy): string | null {
    if (policy.expires_at === undefined) {
      return null;
    }
    const expiresAtMs = Date.parse(policy.expires_at);
    if (!Number.isFinite(expiresAtMs)) {
      return 'policy_grant_invalid_expiry';
    }
    if (Date.now() >= expiresAtMs) {
      return 'policy_grant_expired';
    }
    return null;
  }

  getAllowedSystems(agentId: string): string[] {
    const policy = this.runtimePolicies.get(agentId);
    if (!policy || this.checkPolicyExpiry(policy) !== null) {
      return [];
    }
    return [...policy.allowedSystems];
  }

  setKillSwitch(blocked: boolean | null): void {
    this.runtimeKillSwitch = blocked ? true : null;
  }

  /**
   * Checks the emergency disconnect switch on every request:
   * - MCP_BLOCK_ALL_AGENTS=true (env override) or runtimeKillSwitch=true blocks immediately.
   * - Otherwise reads `block_all_agents` from `mcp_controls` in the database.
   * - Throws if the database switch cannot be read so callers fail closed.
   */
  async isKillSwitchActive(): Promise<boolean> {
    if (this.runtimeKillSwitch === true) {
      return true;
    }
    if (
      this.configService.get<string>('MCP_BLOCK_ALL_AGENTS') === 'true' ||
      process.env.MCP_BLOCK_ALL_AGENTS === 'true'
    ) {
      return true;
    }

    const control = await McpControlModel.findByPk('block_all_agents');
    return Boolean(control?.enabled);
  }

  async revokeAgent(agentId: string, reason = 'revoked'): Promise<void> {
    this.runtimeRevoked.add(agentId);
    await RevokedAgentModel.upsert({
      agent_id: agentId,
      reason,
      revoked_at: new Date(),
    });
  }

  async unrevokeAgent(agentId: string): Promise<void> {
    this.runtimeRevoked.delete(agentId);
    await RevokedAgentModel.destroy({ where: { agent_id: agentId } });
  }

  /**
   * Checks revocation on every request against config and DB store.
   */
  async isAgentRevoked(agentId: string): Promise<boolean> {
    if (this.runtimeRevoked.has(agentId)) {
      return true;
    }

    const envRevoked = (
      this.configService.get<string>('MCP_REVOKED_AGENTS') || ''
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (envRevoked.includes(agentId)) {
      return true;
    }

    const dbRecord = await RevokedAgentModel.findByPk(agentId);
    return Boolean(dbRecord);
  }

  /**
   * Deny-by-default authorization check for an agent calling an MCP tool.
   */
  async authorizeToolCall(
    agentId: string,
    tokenScopes: string[],
    toolName: string,
    systemId?: string,
  ): Promise<AuthorizationDecision> {
    if (await this.isKillSwitchActive()) {
      return { allowed: false, reason: 'global_kill_switch_active' };
    }

    if (!agentId || agentId === 'anonymous') {
      return { allowed: false, reason: 'missing_agent_identity' };
    }

    const revoked = await this.isAgentRevoked(agentId);
    if (revoked) {
      return { allowed: false, reason: 'agent_revoked' };
    }

    const policy = this.runtimePolicies.get(agentId);
    if (!policy) {
      return { allowed: false, reason: 'deny_by_default_no_policy' };
    }

    const expiryReason = this.checkPolicyExpiry(policy);
    if (expiryReason) {
      return { allowed: false, reason: expiryReason };
    }

    if (!policy.allowedTools.includes(toolName)) {
      return { allowed: false, reason: `tool_not_allowed:${toolName}` };
    }

    if (policy.scopes && policy.scopes.length > 0) {
      const hasAllScopes = policy.scopes.every((s) => tokenScopes.includes(s));
      if (!hasAllScopes) {
        return { allowed: false, reason: 'missing_policy_scope' };
      }
    }

    if (systemId && !policy.allowedSystems.includes(systemId)) {
      return { allowed: false, reason: `system_not_allowed:${systemId}` };
    }

    return { allowed: true, reason: 'authorized' };
  }
}
