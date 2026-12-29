import { Sequelize } from 'sequelize-typescript';
import {
  DEVELOPMENT,
  TEST,
  UAT,
  PRODUCTION,
  DATABASE_CONNECTION,
} from '../constants';
import { databaseConfig } from './database.config';

import * as models from '../../models';

let sequelizePromise: Promise<Sequelize> | null = null;

async function createSequelizeInstance(): Promise<Sequelize> {
  if (sequelizePromise) {
    return sequelizePromise;
  }

  sequelizePromise = (async () => {
    let config;
    switch (process.env.NODE_ENV) {
      case DEVELOPMENT:
        config = databaseConfig.development;
        break;
      case TEST:
        config = databaseConfig.test;
        break;
      case UAT:
        config = databaseConfig.uat;
        break;
      case PRODUCTION:
        config = databaseConfig.production;
        break;
      default:
        config = databaseConfig.development;
    }
    const sequelize = new Sequelize(config);
    sequelize.addModels(Object.values(models));
    const isSqlite = config.dialect === 'sqlite';
    const loggingdata = isSqlite
      ? { DIALECT: config.dialect, STORAGE: config.storage }
      : { HOST: config.host, PORT: config.port };
    const dbLabel = isSqlite ? 'SQLite' : config.database;

    try {
      await sequelize.authenticate();
      if (isSqlite && process.env.NODE_ENV === 'test') {
        await sequelize.sync();
      }
      if (process.env.NODE_ENV !== 'test') {
        console.log(loggingdata);
        console.log(`${dbLabel} DB CONNECTED!`);
      }
    } catch (err) {
      console.error(loggingdata);
      console.error(`${dbLabel} DB Connection Error !!`);
      console.error(err);
    }

    return sequelize;
  })();

  return sequelizePromise;
}

export const databaseProviders = [
  {
    name: DATABASE_CONNECTION,
    provide: DATABASE_CONNECTION,
    useFactory: createSequelizeInstance,
  },
];

export const sequelizeWriteInstance = createSequelizeInstance();
