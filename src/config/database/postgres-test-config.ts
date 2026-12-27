import * as path from 'node:path';

export interface ParsedPostgresTestAdminUrl {
  adminUrl: string;
  hostname: string;
  port: string;
  dbName: string;
}

export function parsePostgresTestAdminUrl(
  adminUrl?: string,
): ParsedPostgresTestAdminUrl {
  if (!adminUrl || !adminUrl.trim()) {
    throw new Error(
      'TEST_POSTGRES_ADMIN_URL is required to run PostgreSQL permission tests against db/postgres-setup.sql',
    );
  }

  const parsed = new URL(adminUrl);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || !dbName.toLowerCase().includes('test')) {
    throw new Error(
      `Refusing to run PostgreSQL permission tests: database name "${dbName}" must contain "test"`,
    );
  }

  return {
    adminUrl,
    hostname: parsed.hostname,
    port: parsed.port || '5432',
    dbName,
  };
}

export function resolvePostgresSetupSqlPath(): string {
  return path.resolve(process.cwd(), 'db/postgres-setup.sql');
}
