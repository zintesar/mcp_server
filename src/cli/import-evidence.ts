import 'dotenv/config';
import { databaseProviders } from '../config/database/database.providers';
import { importEvidenceFromFile, type EvidenceType } from './evidence-importer';

function parseCliArgs(argv: string[]): {
  type: EvidenceType;
  file: string;
} {
  let type: string | undefined;
  let file: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--type' && argv[i + 1]) {
      type = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--file' && argv[i + 1]) {
      file = argv[i + 1];
      i += 1;
    }
  }

  if (type !== 'defects' && type !== 'uat' && type !== 'test_runs') {
    throw new Error('Usage: --type <defects|uat|test_runs> --file <path>');
  }
  if (!file) {
    throw new Error('Missing --file <path>');
  }

  return { type, file };
}

async function main() {
  const { type, file } = parseCliArgs(process.argv.slice(2));
  const sequelize = await databaseProviders[0].useFactory();
  try {
    const count = await importEvidenceFromFile(type, file, sequelize);
    console.log(`Imported ${count} ${type} record(s) from ${file}`);
  } finally {
    await sequelize.close();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Evidence import failed: ${message}`);
  process.exit(1);
});
