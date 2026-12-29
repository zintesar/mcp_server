import { Inject, Injectable, Optional } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from '../../config/constants';
import { AlertingService } from './alerting.service';

export interface AuditRecordInput {
  agentId: string;
  toolName?: string | null;
  systemId?: string | null;
  decision: 'allow' | 'deny';
  reason?: string | null;
  timestamp?: Date;
}

@Injectable()
export class AuditService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly sequelize: Sequelize,
    @Optional() private readonly alertingService?: AlertingService,
  ) {}

  /**
   * Persists an audit record for every MCP call (allowed or denied).
   * Throws on failure so callers can fail closed without returning data.
   */
  async record(input: AuditRecordInput): Promise<void> {
    if (!this.sequelize) {
      throw new Error('Audit database connection unavailable');
    }

    await this.sequelize.query(
      'INSERT INTO audit_logs (agent_id, tool_name, system_id, decision, reason, timestamp) VALUES (:agentId, :toolName, :systemId, :decision, :reason, :timestamp)',
      {
        replacements: {
          agentId: input.agentId,
          toolName: input.toolName ?? null,
          systemId: input.systemId ?? null,
          decision: input.decision,
          reason: input.reason ?? null,
          timestamp: input.timestamp ?? new Date(),
        },
        type: QueryTypes.INSERT,
      },
    );

    this.alertingService?.evaluate(input);
  }
}
