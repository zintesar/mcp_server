import { jest } from '@jest/globals';
import { Sequelize } from 'sequelize-typescript';
import { winstonLog } from '../winstonLog';
import { databaseConfig } from './database.config';
import { AuditLogModel } from '../../models/audit-log.model';

describe('databaseConfig SQL logging', () => {
  it('sets logging: false for development, test, and production', () => {
    expect(databaseConfig.development.logging).toBe(false);
    expect(databaseConfig.test.logging).toBe(false);
    expect(databaseConfig.production.logging).toBe(false);
  });

  it('emits no SQL or inserted values to console or winston logs', async () => {
    process.env.DB_CONNECTION = 'sqlite';
    process.env.DB_STORAGE = ':memory:';

    const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const winstonSpy = jest.spyOn(winstonLog, 'log');

    const sequelize = new Sequelize(databaseConfig.test as never);
    sequelize.addModels([AuditLogModel]);
    await sequelize.sync();
    await sequelize.query('SELECT 1+1 AS result');

    const sqlCalls = winstonSpy.mock.calls.filter((call) =>
      JSON.stringify(call).includes('Executing ('),
    );
    expect(sqlCalls).toHaveLength(0);
    expect(consoleSpy).not.toHaveBeenCalled();

    consoleSpy.mockRestore();
    winstonSpy.mockRestore();
    await sequelize.close();
  });
});
