import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { winstonLog } from '../../config/winstonLog';

export const ALERT_FETCH = Symbol('ALERT_FETCH');

export type AlertEventType = 'kill_switch_triggered' | 'repeated_denials';

export interface SecurityAlert {
  type: AlertEventType;
  agent_id: string;
  reason: string;
  tool_name: string | null;
  system_id: string | null;
  count_in_window: number;
  timestamp: string;
}

@Injectable()
export class AlertingService {
  private readonly webhookUrl: string | null;
  private readonly denialThreshold: number;
  private readonly denialWindowMs: number;
  private readonly denialHistory = new Map<string, number[]>();
  private readonly fetchFn: typeof fetch;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() @Inject(ALERT_FETCH) fetchFn?: typeof fetch,
  ) {
    this.webhookUrl =
      this.configService?.get<string>('ALERT_WEBHOOK_URL')?.trim() || null;
    this.denialThreshold =
      this.configService?.get<number>('ALERT_DENIAL_THRESHOLD') ?? 5;
    this.denialWindowMs =
      this.configService?.get<number>('ALERT_DENIAL_WINDOW_MS') ?? 60_000;
    this.fetchFn = fetchFn ?? fetch;
  }

  evaluate(input: {
    agentId: string;
    toolName?: string | null;
    systemId?: string | null;
    decision: 'allow' | 'deny';
    reason?: string | null;
    timestamp?: Date;
  }): SecurityAlert | null {
    if (input.decision !== 'deny') {
      return null;
    }

    const reason = input.reason ?? 'denied';
    const ts = (input.timestamp ?? new Date()).getTime();

    if (
      reason === 'global_kill_switch_active' ||
      reason === 'kill_switch_unreadable'
    ) {
      const alert: SecurityAlert = {
        type: 'kill_switch_triggered',
        agent_id: input.agentId,
        reason,
        tool_name: input.toolName ?? null,
        system_id: input.systemId ?? null,
        count_in_window: 1,
        timestamp: new Date(ts).toISOString(),
      };
      this.emit(alert);
      return alert;
    }

    const cutoff = ts - this.denialWindowMs;
    const recent = (this.denialHistory.get(input.agentId) ?? []).filter(
      (t) => t > cutoff,
    );
    recent.push(ts);
    this.denialHistory.set(input.agentId, recent);

    if (recent.length >= this.denialThreshold) {
      const alert: SecurityAlert = {
        type: 'repeated_denials',
        agent_id: input.agentId,
        reason,
        tool_name: input.toolName ?? null,
        system_id: input.systemId ?? null,
        count_in_window: recent.length,
        timestamp: new Date(ts).toISOString(),
      };
      this.emit(alert);
      return alert;
    }

    return null;
  }

  private emit(alert: SecurityAlert): void {
    winstonLog.warn(
      `SECURITY_ALERT type=${alert.type} agent=${alert.agent_id} reason=${alert.reason} count=${alert.count_in_window}`,
      { label: 'SecurityAlert' },
    );

    if (!this.webhookUrl) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    void this.fetchFn(this.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(alert),
      signal: controller.signal,
    })
      .catch(() => {
        winstonLog.error('Failed to deliver security alert webhook', {
          label: 'SecurityAlert',
        });
      })
      .finally(() => clearTimeout(timer));
  }
}
