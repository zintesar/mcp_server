import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { AlertingService } from './alerting.service';

describe('AlertingService', () => {
  function createConfig(
    overrides: Record<string, unknown> = {},
  ): ConfigService {
    return {
      get: (key: string) => overrides[key],
    } as unknown as ConfigService;
  }

  it('triggers an immediate alert on kill-switch denial events and posts to webhook', async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('ok', { status: 200 }));

    const alerting = new AlertingService(
      createConfig({ ALERT_WEBHOOK_URL: 'https://alerts.internal/hook' }),
      fetchMock,
    );

    const alert = alerting.evaluate({
      agentId: 'agent-1',
      toolName: 'list_systems',
      decision: 'deny',
      reason: 'global_kill_switch_active',
    });

    expect(alert?.type).toBe('kill_switch_triggered');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://alerts.internal/hook');
  });

  it('triggers repeated_denials alert when threshold is reached within window', () => {
    const alerting = new AlertingService(
      createConfig({
        ALERT_DENIAL_THRESHOLD: 3,
        ALERT_DENIAL_WINDOW_MS: 60_000,
      }),
    );

    const base = Date.now();
    expect(
      alerting.evaluate({
        agentId: 'agent-x',
        decision: 'deny',
        reason: 'tool_not_allowed:foo',
        timestamp: new Date(base),
      }),
    ).toBeNull();

    expect(
      alerting.evaluate({
        agentId: 'agent-x',
        decision: 'deny',
        reason: 'tool_not_allowed:foo',
        timestamp: new Date(base + 1000),
      }),
    ).toBeNull();

    const third = alerting.evaluate({
      agentId: 'agent-x',
      decision: 'deny',
      reason: 'tool_not_allowed:foo',
      timestamp: new Date(base + 2000),
    });

    expect(third?.type).toBe('repeated_denials');
    expect(third?.count_in_window).toBe(3);
  });

  it('ignores allowed calls', () => {
    const alerting = new AlertingService(createConfig());
    expect(
      alerting.evaluate({
        agentId: 'agent-1',
        decision: 'allow',
        reason: 'authorized',
      }),
    ).toBeNull();
  });
});
