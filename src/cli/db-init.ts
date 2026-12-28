import 'dotenv/config';
import { databaseProviders } from '../config/database/database.providers';
import { McpControlModel } from '../models/mcp-control.model';

async function main() {
  if (process.env.DB_CONNECTION !== 'sqlite') {
    throw new Error(
      'db:init is only for local SQLite development; use db/mssql-setup.sql for SQL Server',
    );
  }

  const sequelize = await databaseProviders[0].useFactory();
  try {
    await sequelize.sync();
    await McpControlModel.findOrCreate({
      where: { control_key: 'block_all_agents' },
      defaults: {
        control_key: 'block_all_agents',
        enabled: false,
        updated_at: new Date(),
      },
    });
    console.log('SQLite development tables initialized');
  } finally {
    await sequelize.close();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`db:init failed: ${message}`);
  process.exit(1);
});
