import * as fs from 'node:fs';
import {
  parseMssqlTestAdminUrl,
  resolveMssqlSetupSqlPath,
} from './mssql-test-config';

describe('MSSQL permission test configuration', () => {
  it('returns null when TEST_MSSQL_ADMIN_URL is not set (so test suite skips)', () => {
    expect(parseMssqlTestAdminUrl(undefined)).toBeNull();
  });

  it('refuses to run when database name does not contain "test"', () => {
    expect(() =>
      parseMssqlTestAdminUrl('mssql://sa:Pass@127.0.0.1:1433/nec_mcp_prod'),
    ).toThrow(/test/i);
  });

  it('accepts a database name containing "test" and resolves db/mssql-setup.sql from process.cwd()', () => {
    const parsed = parseMssqlTestAdminUrl(
      'mssql://sa:Pass@127.0.0.1:1433/nec_mcp_test',
    );
    expect(parsed?.dbName).toBe('nec_mcp_test');

    const sqlPath = resolveMssqlSetupSqlPath();
    expect(fs.existsSync(sqlPath)).toBe(true);
  });
});
