import {
  IDatabaseConfig,
  SequelizeLoggingFunction,
} from './database.interface';
import { winstonLog } from '../winstonLog';

const isSqlite = () => process.env.DB_CONNECTION === 'sqlite';

const sequelizeLogging: SequelizeLoggingFunction = (
  sql: string,
  queryObject?: { bind?: unknown },
) => {
  const transactionid =
    queryObject && (queryObject as Record<string, any>)['replacements']
      ? (queryObject as Record<string, any>)['replacements'][
          'transactionid_for_log'
        ]
      : null;

  // Never interpolate bind/parameter values into logs
  winstonLog.log(
    'info',
    '%o',
    { message: JSON.stringify(sql), transactionid_for_log: transactionid },
    { label: 'Db-Log', transactionid_for_log: transactionid },
  );
};

function buildConfig(databaseName?: string) {
  const dialect = isSqlite() ? 'sqlite' : 'postgres';
  const baseConfig: Record<string, unknown> = {
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    dialect,
    storage: isSqlite() ? process.env.DB_STORAGE || ':memory:' : undefined,
    database: databaseName,
    dialectOptions:
      dialect === 'postgres' && process.env.DB_USE_UTC !== undefined
        ? { useUTC: process.env.DB_USE_UTC === 'true' }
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
    logging: sequelizeLogging,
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
  get production() {
    return buildConfig(process.env.DB_NAME_PRODUCTION);
  },
};
