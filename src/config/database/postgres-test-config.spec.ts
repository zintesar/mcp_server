import * as fs from 'node:fs';
import {
  parsePostgresTestAdminUrl,
  resolvePostgresSetupSqlPath,
} from './postgres-test-config';

describe('Postgres permission test configuration', () => {
  it('refuses to run when TEST_POSTGRES_ADMIN_URL is missing', () => {
    expect(() => parsePostgresTestAdminUrl(undefined)).toThrow(
      'TEST_POSTGRES_ADMIN_URL',
    );
  });

  it('refuses to run when database name does not contain "test"', () => {
    expect(() =>
      parsePostgresTestAdminUrl('postgres://postgres:pass@127.0.0.1:5432/nec_mcp_prod'),
    ).toThrow(/test/i);
  });

  it('accepts a database name containing "test" and resolves db/postgres-setup.sql from process.cwd()', () => {
    const parsed = parsePostgresTestAdminUrl(
      'postgres://postgres:pass@127.0.0.1:5432/nec_mcp_test',
    );
    expect(parsed.dbName).toBe('nec_mcp_test');

    const sqlPath = resolvePostgresSetupSqlPath();
    expect(fs.existsSync(sqlPath)).toBe(true);
  });
});
