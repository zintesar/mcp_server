import { Inject, Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from '../../config/constants';
import { AuditLogModel } from '../../models/audit-log.model';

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
  ) {}

  /**
   * Persists an audit record for every MCP call (allowed or denied).
   * Throws on failure so callers can fail closed without returning data.
   */
  async record(input: AuditRecordInput): Promise<void> {
    if (!this.sequelize) {
      throw new Error('Audit database connection unavailable');
    }

    await AuditLogModel.create({
      agent_id: input.agentId,
      tool_name: input.toolName ?? null,
      system_id: input.systemId ?? null,
      decision: input.decision,
      reason: input.reason ?? null,
      timestamp: input.timestamp ?? new Date(),
    });
  }
}
