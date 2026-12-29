import { IDatabaseConfig } from './database.interface';

const isSqlite = () => process.env.DB_CONNECTION === 'sqlite';

function buildConfig(databaseName?: string) {
  const dialect = isSqlite() ? 'sqlite' : 'mssql';
  const baseConfig: Record<string, unknown> = {
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    dialect,
    storage: isSqlite() ? process.env.DB_STORAGE || ':memory:' : undefined,
    database: databaseName,
    dialectOptions:
      dialect === 'mssql'
        ? {
            options: {
              encrypt: process.env.DB_ENCRYPT !== 'false',
              trustServerCertificate:
                process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
            },
          }
        : {},
    define: {
      timestamps: false,
    },
    pool: {
      max: 40,
      min: 0,
      acquire: 60000,
      idle: 10000,
    },
    logging: false,
  };

  if (dialect !== 'sqlite' && process.env.DB_TIMEZONE) {
    baseConfig.timezone = process.env.DB_TIMEZONE;
  }

  return baseConfig;
}

export const databaseConfig: IDatabaseConfig = {
  get development() {
    return buildConfig(process.env.DB_NAME_DEVELOPMENT);
  },
  get test() {
    return buildConfig(process.env.DB_NAME_TEST);
  },
  get uat() {
    return buildConfig(process.env.DB_NAME_UAT);
  },
  get production() {
    return buildConfig(process.env.DB_NAME_PRODUCTION);
  },
};
