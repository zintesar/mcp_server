import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Sequelize } from 'sequelize-typescript';
import {
  importEvidenceFromFile,
  importEvidenceRecords,
  parseCsv,
} from './evidence-importer';
import { EvidenceDefectModel } from '../models/evidence-defect.model';
import { EvidenceTestRunModel } from '../models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../models/evidence-uat-case.model';

describe('Evidence Importer', () => {
  let sequelize: Sequelize;

  beforeAll(async () => {
    sequelize = new Sequelize({
      dialect: 'sqlite',
      storage: ':memory:',
      logging: false,
    });
    sequelize.addModels([
      EvidenceDefectModel,
      EvidenceUatCaseModel,
      EvidenceTestRunModel,
    ]);
    await sequelize.sync();
  });

  beforeEach(async () => {
    await EvidenceDefectModel.destroy({ where: {} });
    await EvidenceUatCaseModel.destroy({ where: {} });
    await EvidenceTestRunModel.destroy({ where: {} });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('imports valid JSON defects and CSV UAT cases', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nec-import-'));
    try {
      const jsonPath = path.join(tmpDir, 'defects.json');
      await fs.writeFile(
        jsonPath,
        JSON.stringify([
          {
            system_id: 'NEC-07',
            severity: 'high',
            title: 'Sample wallet balance refresh lag',
            status: 'open',
            description: 'Sample defect recorded during portal check',
            source: 'sample-qa-sheet',
            recorded_at: '2026-12-20T10:00:00Z',
          },
        ]),
      );

      const defectCount = await importEvidenceFromFile(
        'defects',
        jsonPath,
        sequelize,
      );
      expect(defectCount).toBe(1);

      const csvPath = path.join(tmpDir, 'uat.csv');
      await fs.writeFile(
        csvPath,
        [
          'system_id,case_key,title,status,evidence_ref,source,recorded_at',
          'NEC-03,UAT-001,"Admin login, role check",passed,evidence://uat/001,sample-uat-csv,2026-12-21T12:00:00Z',
        ].join('\n'),
      );

      const uatCount = await importEvidenceFromFile('uat', csvPath, sequelize);
      expect(uatCount).toBe(1);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('parses quoted CSV fields correctly', () => {
    const rows = parseCsv(
      'a,b\n"hello, world","quote ""test"""\nplain,value\n',
    );
    expect(rows).toEqual([
      { a: 'hello, world', b: 'quote "test"' },
      { a: 'plain', b: 'value' },
    ]);
  });

  it.each([
    ['email', 'Contact user@example.com for details'],
    ['phone', 'Call +1 555-234-5678'],
    [
      'JWT',
      'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart123',
    ],
    ['private key', '-----BEGIN RSA PRIVATE KEY-----'],
    ['secret assignment', 'password=SuperSecretValue123'],
    ['card/account number', '4111 1111 1111 1111'],
  ])(
    'rejects records containing likely %s PII/secret',
    async (_label, text) => {
      await expect(
        importEvidenceRecords(
          'defects',
          [
            {
              system_id: 'NEC-01',
              severity: 'medium',
              title: text,
              status: 'open',
              source: 'sample-qa',
              recorded_at: '2026-12-20T10:00:00Z',
            },
          ],
          sequelize,
        ),
      ).rejects.toThrow('Import rejected');

      const count = await EvidenceDefectModel.count();
      expect(count).toBe(0);
    },
  );
});
