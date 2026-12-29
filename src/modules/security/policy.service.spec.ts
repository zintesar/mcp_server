import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { PolicyService } from './policy.service';

describe('PolicyService', () => {
  it('enforces deny-by-default, allowedTools, and allowedSystems', async () => {
    const configService = {
      get: (key: string) => {
        if (key === 'MCP_AGENT_POLICIES') {
          return JSON.stringify({
            'agent-1': {
              allowedTools: ['list_systems', 'get_uat_status'],
              allowedSystems: ['NEC-01', 'NEC-07'],
              scopes: ['mcp:read'],
            },
          });
        }
        return undefined;
      },
    } as unknown as ConfigService;

    const policyService = new PolicyService(configService);
    jest.spyOn(policyService, 'isKillSwitchActive').mockResolvedValue(false);
    jest.spyOn(policyService, 'isAgentRevoked').mockResolvedValue(false);

    const unknown = await policyService.authorizeToolCall(
      'agent-unknown',
      ['mcp:read'],
      'list_systems',
    );
    expect(unknown).toEqual({
      allowed: false,
      reason: 'deny_by_default_no_policy',
    });

    const disallowedTool = await policyService.authorizeToolCall(
      'agent-1',
      ['mcp:read'],
      'get_test_results',
      'NEC-01',
    );
    expect(disallowedTool).toEqual({
      allowed: false,
      reason: 'tool_not_allowed:get_test_results',
    });

    const disallowedSystem = await policyService.authorizeToolCall(
      'agent-1',
      ['mcp:read'],
      'get_uat_status',
      'NEC-03',
    );
    expect(disallowedSystem).toEqual({
      allowed: false,
      reason: 'system_not_allowed:NEC-03',
    });

    const allowed = await policyService.authorizeToolCall(
      'agent-1',
      ['mcp:read'],
      'get_uat_status',
      'NEC-07',
    );
    expect(allowed).toEqual({
      allowed: true,
      reason: 'authorized',
    });
  });

  it('allows future expires_at and denies expired or invalid expires_at grants', async () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 60 * 1000).toISOString();

    const configService = {
      get: (key: string) => {
        if (key === 'MCP_AGENT_POLICIES') {
          return JSON.stringify({
            'agent-future': {
              allowedTools: ['list_systems'],
              allowedSystems: ['NEC-03'],
              scopes: ['mcp:read'],
              expires_at: futureIso,
            },
            'agent-expired': {
              allowedTools: ['list_systems'],
              allowedSystems: ['NEC-03'],
              scopes: ['mcp:read'],
              expires_at: pastIso,
            },
            'agent-bad-expiry': {
              allowedTools: ['list_systems'],
              allowedSystems: ['NEC-03'],
              scopes: ['mcp:read'],
              expires_at: 'not-a-date',
            },
          });
        }
        return undefined;
      },
    } as unknown as ConfigService;

    const policyService = new PolicyService(configService);
    jest.spyOn(policyService, 'isKillSwitchActive').mockResolvedValue(false);
    jest.spyOn(policyService, 'isAgentRevoked').mockResolvedValue(false);

    expect(
      await policyService.authorizeToolCall(
        'agent-future',
        ['mcp:read'],
        'list_systems',
        'NEC-03',
      ),
    ).toEqual({ allowed: true, reason: 'authorized' });
    expect(policyService.getAllowedSystems('agent-future')).toEqual(['NEC-03']);

    expect(
      await policyService.authorizeToolCall(
        'agent-expired',
        ['mcp:read'],
        'list_systems',
        'NEC-03',
      ),
    ).toEqual({ allowed: false, reason: 'policy_grant_expired' });
    expect(policyService.getAllowedSystems('agent-expired')).toEqual([]);

    expect(
      await policyService.authorizeToolCall(
        'agent-bad-expiry',
        ['mcp:read'],
        'list_systems',
        'NEC-03',
      ),
    ).toEqual({ allowed: false, reason: 'policy_grant_invalid_expiry' });
  });
});
