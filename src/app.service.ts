import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from './config/constants';
import { McpControlModel } from './models/mcp-control.model';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  database: 'up' | 'down';
  kill_switch: 'inactive' | 'active' | 'unreadable';
  timestamp: string;
}

@Injectable()
export class AppService {
  constructor(
    @Optional()
    @Inject(DATABASE_CONNECTION)
    private readonly sequelize?: Sequelize,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  getHello(): string {
    return 'Hello World!';
  }

  async getHealth(): Promise<HealthStatus> {
    const service =
      this.configService?.get<string>('SERVICE_NAME') || 'nec-mcp-server';

    let database: 'up' | 'down' = 'down';
    if (this.sequelize) {
      try {
        await this.sequelize.authenticate();
        database = 'up';
      } catch {
        database = 'down';
      }
    }

    let killSwitch: 'inactive' | 'active' | 'unreadable' = 'unreadable';
    const envBlocked =
      this.configService?.get<string>('MCP_BLOCK_ALL_AGENTS') === 'true' ||
      process.env.MCP_BLOCK_ALL_AGENTS === 'true';

    if (envBlocked) {
      killSwitch = 'active';
    } else if (database === 'up') {
      try {
        const control = await McpControlModel.findByPk('block_all_agents');
        killSwitch = control?.enabled ? 'active' : 'inactive';
      } catch {
        killSwitch = 'unreadable';
      }
    }

    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service,
      database,
      kill_switch: killSwitch,
      timestamp: new Date().toISOString(),
    };
  }
}
