import * as path from 'node:path';

export interface ParsedMssqlTestAdminUrl {
  adminUrl: string;
  hostname: string;
  port: string;
  username: string;
  password: string;
  dbName: string;
}

export function parseMssqlTestAdminUrl(
  adminUrl?: string,
): ParsedMssqlTestAdminUrl | null {
  if (!adminUrl || !adminUrl.trim()) {
    return null;
  }

  const parsed = new URL(adminUrl);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || !dbName.toLowerCase().includes('test')) {
    throw new Error(
      `Refusing to run SQL Server permission tests: database name "${dbName}" must contain "test"`,
    );
  }

  return {
    adminUrl,
    hostname: parsed.hostname,
    port: parsed.port || '1433',
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    dbName,
  };
}

export function resolveMssqlSetupSqlPath(): string {
  return path.resolve(process.cwd(), 'db/mssql-setup.sql');
}
