import 'dotenv/config';
import { databaseProviders } from '../config/database/database.providers';
import {
  importEvidenceFromFile,
  parseImportCliArgs,
} from './evidence-importer';

async function main() {
  const { type, file, reviewedBy } = parseImportCliArgs(process.argv.slice(2));
  const sequelize = await databaseProviders[0].useFactory();
  try {
    const count = await importEvidenceFromFile(type, file, sequelize);
    console.log(
      `Imported ${count} ${type} record(s) from ${file} (reviewed by: ${reviewedBy})`,
    );
  } finally {
    await sequelize.close();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Evidence import failed: ${message}`);
  process.exit(1);
});
