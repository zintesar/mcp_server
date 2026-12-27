import { jest } from '@jest/globals';
import { Sequelize } from 'sequelize-typescript';
import { AuditLogModel } from '../../models/audit-log.model';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('inserts audit logs with returning: false (no RETURNING clause for INSERT-only Postgres role)', async () => {
    const sequelize = new Sequelize({
      dialect: 'postgres',
      host: '127.0.0.1',
      database: 'nec_mcp',
      username: 'nec_mcp_server',
      logging: false,
    });
    sequelize.addModels([AuditLogModel]);

    const executedSql: string[] = [];
    jest.spyOn(sequelize, 'query').mockImplementation(async (sql: unknown) => {
      executedSql.push(String(sql));
      return [[], 1] as never;
    });

    const service = new AuditService(sequelize);
    await service.record({
      agentId: 'agent-1',
      toolName: 'list_systems',
      systemId: null,
      decision: 'allow',
      reason: 'authorized',
      timestamp: new Date('2026-12-27T00:00:00Z'),
    });

    expect(executedSql).toHaveLength(1);
    expect(executedSql[0].toUpperCase()).toContain('INSERT INTO AUDIT_LOGS');
    expect(executedSql[0].toUpperCase()).not.toContain('RETURNING');

    await sequelize.close();
  });
});
