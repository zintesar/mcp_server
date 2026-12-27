import Transport from 'winston-transport';
import { sequelizeWriteInstance } from './sequelize-instance';
import { LogModel as Log } from '../models';

export class SequelizeTransport extends Transport {
  private LogModel: typeof Log | null = null;

  constructor(
    opts: Transport.TransportStreamOptions & { sequelize?: unknown },
  ) {
    super(opts);
    void this.initializeSequelizeModel();
  }

  async initializeSequelizeModel() {
    try {
      const sequelize = await sequelizeWriteInstance;
      if (sequelize && sequelize.isDefined('LogModel')) {
        this.LogModel = sequelize.model('LogModel') as typeof Log;
      }
    } catch (error) {
      console.error('Error initializing Sequelize model:', error);
    }
  }

  async log(info: Record<string, any>, callback: () => void) {
    let { level, message, transactionid_for_log = null, ...meta } = info;
    transactionid_for_log =
      transactionid_for_log ||
      (message && typeof message === 'object'
        ? message['transactionid_for_log']
        : null);
    if (!this.LogModel) {
      callback();
      return;
    }

    try {
      await this.LogModel.create(
        {
          level,
          message:
            typeof message === 'string' ? message : JSON.stringify(message),
          meta,
          timestamp: new Date(),
          transactionid: transactionid_for_log,
        },
        { logging: false },
      );
    } catch (error) {
      console.error('Error logging to database', error);
    }

    callback();
  }
}
