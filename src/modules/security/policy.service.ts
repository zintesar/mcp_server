import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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

  getAllowedSystems(agentId: string): string[] {
    const policy = this.runtimePolicies.get(agentId);
    return policy ? [...policy.allowedSystems] : [];
  }

  setKillSwitch(blocked: boolean | null): void {
    this.runtimeKillSwitch = blocked;
  }

  isKillSwitchActive(): boolean {
    if (this.runtimeKillSwitch !== null) {
      return this.runtimeKillSwitch;
    }
    return (
      this.configService.get<string>('MCP_BLOCK_ALL_AGENTS') === 'true' ||
      process.env.MCP_BLOCK_ALL_AGENTS === 'true'
    );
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
    if (this.isKillSwitchActive()) {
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
