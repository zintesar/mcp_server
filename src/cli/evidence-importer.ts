import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Sequelize } from 'sequelize-typescript';
import * as z from 'zod';
import { EvidenceDefectModel } from '../models/evidence-defect.model';
import { EvidenceTestRunModel } from '../models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../models/evidence-uat-case.model';

export type EvidenceType = 'defects' | 'uat' | 'test_runs';

const SENSITIVE_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  {
    label: 'email address',
    regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  },
  {
    label: 'phone number',
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/,
  },
  {
    label: 'international phone number',
    regex: /\+\d{10,15}\b/,
  },
  {
    label: 'national ID or SSN',
    regex: /\b\d{3}-\d{2}-\d{4}\b/,
  },
  {
    label: 'JWT token',
    regex: /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
  },
  {
    label: 'PEM block or private key',
    regex: /-----BEGIN [A-Z0-9 ]+-----/,
  },
  {
    label: 'URL or connection string with embedded credentials',
    regex: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@/i,
  },
  {
    label: 'AWS access key ID',
    regex: /\b(?:AKIA|ASIA|AROA|AIDA)[0-9A-Z]{16}\b/,
  },
  {
    label: 'Google API key',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
  },
  {
    label: 'GitHub token',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/,
  },
  {
    label: 'Slack token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    label: 'Stripe key',
    regex: /\b(?:sk|pk|rk)_(?:live|test)_[0-9a-zA-Z]{16,}\b/,
  },
  {
    label: 'authorization or cookie header',
    regex: /\b(?:authorization|cookie|set-cookie|x-api-key)\s*:\s*\S+/i,
  },
  {
    label: 'credential, PIN, OTP, or secret assignment',
    regex:
      /\b(?:password|passwd|secret|api_?key|access_?token|bearer|pin|otp)\s*(?:[:=]|\bis\b)\s*\S+/i,
  },
  {
    label: 'passport number',
    regex: /\bpassport\s*(?:no\.?|number|#|:|\bis\b)?\s*[A-Z0-9]{6,12}\b/i,
  },
  {
    label: 'card or long account number',
    regex: /\b(?:\d[ -]*?){13,19}\b/,
  },
];

/**
 * Known limitations of pattern-based PII/secret detection:
 * - Arbitrary human names without email/phone/ID structure (e.g. "John Doe reported a bug")
 * - Unlabeled free-text secrets or passphrases without a key/prefix
 * - Proprietary or novel token formats not matching known prefixes or JWT/PEM structure
 * - Obfuscated, encoded, hashed, or split secrets across multiple fields/rows
 * - Sensitive data stored externally behind an evidence_ref URL or ticket link
 */
export const IMPORT_FILTER_LIMITATIONS: readonly string[] = [
  'Arbitrary human names without email, phone, or structured ID',
  'Unlabeled free-text secrets or passphrases without a key/prefix',
  'Proprietary or novel token formats not matching known prefixes or JWT/PEM structure',
  'Obfuscated, encoded, hashed, or split secrets across multiple fields or rows',
  'Sensitive data stored externally behind an evidence_ref URL or ticket reference',
];

const systemIdSchema = z
  .string()
  .trim()
  .regex(/^NEC-(?:0[1-9]|1[0-5])$/, 'system_id must be NEC-01..NEC-15');

const isoDateSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'recorded_at must be a valid ISO date/time string',
  })
  .transform((val) => new Date(val));

const defectRecordSchema = z.object({
  system_id: systemIdSchema,
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  title: z.string().trim().min(1).max(512),
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']),
  description: z.string().trim().max(4000).optional().nullable(),
  source: z.string().trim().min(1).max(255),
  recorded_at: isoDateSchema,
});

const uatRecordSchema = z.object({
  system_id: systemIdSchema,
  case_key: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(512),
  status: z.enum(['passed', 'failed', 'blocked', 'pending']),
  evidence_ref: z.string().trim().min(1).max(512),
  source: z.string().trim().min(1).max(255),
  recorded_at: isoDateSchema,
});

const testRunRecordSchema = z.object({
  system_id: systemIdSchema,
  suite_name: z.string().trim().min(1).max(255),
  status: z.enum(['passed', 'failed', 'partial']),
  passed_count: z.coerce.number().int().min(0),
  failed_count: z.coerce.number().int().min(0),
  skipped_count: z.coerce.number().int().min(0),
  evidence_ref: z.string().trim().max(512).optional().nullable(),
  source: z.string().trim().min(1).max(255),
  recorded_at: isoDateSchema,
});

const EXEMPT_EVIDENCE_ID_REGEX =
  /\b(?:UAT-\d{8}-\d{4}|(?:TR|DEF)-\d{8}-\d{3})\b/g;

export function detectSensitiveData(value: string): string | null {
  const sanitizedForExemptIds = value.replace(EXEMPT_EVIDENCE_ID_REGEX, ' ');
  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.regex.test(sanitizedForExemptIds)) {
      return pattern.label;
    }
  }
  return null;
}

export function parseImportCliArgs(argv: string[]): {
  type: EvidenceType;
  file: string;
  reviewedBy: string;
} {
  let type: string | undefined;
  let file: string | undefined;
  let reviewedBy: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--type' && argv[i + 1]) {
      type = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--file' && argv[i + 1]) {
      file = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--reviewed-by' && argv[i + 1]) {
      reviewedBy = argv[i + 1].trim();
      i += 1;
    }
  }

  if (type !== 'defects' && type !== 'uat' && type !== 'test_runs') {
    throw new Error(
      'Usage: --type <defects|uat|test_runs> --file <path> --reviewed-by <name>',
    );
  }
  if (!file) {
    throw new Error('Missing --file <path>');
  }
  if (!reviewedBy) {
    throw new Error(
      'Missing --reviewed-by <name> (a person must review each file before import)',
    );
  }

  return { type, file, reviewedBy };
}

export function assertNoSensitiveData(
  record: Record<string, unknown>,
  rowIndex: number,
): void {
  for (const [field, value] of Object.entries(record)) {
    if (typeof value !== 'string') {
      continue;
    }
    const match = detectSensitiveData(value);
    if (match) {
      throw new Error(
        `Import rejected at row ${rowIndex + 1} (field "${field}"): detected likely ${match}`,
      );
    }
  }
}

export function parseCsv(content: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = (cells[idx] ?? '').trim();
    });
    return obj;
  });
}

export function parseEvidenceContent(
  content: string,
  format: 'json' | 'csv',
): unknown[] {
  if (format === 'json') {
    const parsed: unknown = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error('JSON evidence file must contain an array of records');
    }
    return parsed;
  }
  return parseCsv(content);
}

export async function importEvidenceRecords(
  type: EvidenceType,
  rawRecords: unknown[],
  sequelize: Sequelize,
): Promise<number> {
  if (rawRecords.length === 0) {
    throw new Error('Evidence file contains no records');
  }

  const schema =
    type === 'defects'
      ? defectRecordSchema
      : type === 'uat'
        ? uatRecordSchema
        : testRunRecordSchema;

  const validatedRows = rawRecords.map((raw, idx) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new Error(`Row ${idx + 1} must be an object`);
    }
    assertNoSensitiveData(raw as Record<string, unknown>, idx);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(
        `Validation failed at row ${idx + 1}: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      );
    }
    return parsed.data;
  });

  await sequelize.transaction(async (transaction) => {
    if (type === 'defects') {
      await EvidenceDefectModel.bulkCreate(
        validatedRows as Array<Record<string, unknown>>,
        { transaction },
      );
    } else if (type === 'uat') {
      await EvidenceUatCaseModel.bulkCreate(
        validatedRows as Array<Record<string, unknown>>,
        { transaction },
      );
    } else {
      await EvidenceTestRunModel.bulkCreate(
        validatedRows as Array<Record<string, unknown>>,
        { transaction },
      );
    }
  });

  return validatedRows.length;
}

export async function importEvidenceFromFile(
  type: EvidenceType,
  filePath: string,
  sequelize: Sequelize,
): Promise<number> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.json' && ext !== '.csv') {
    throw new Error(`Unsupported file extension "${ext}". Use .json or .csv`);
  }

  const content = await fs.readFile(filePath, 'utf8');
  const rawRecords = parseEvidenceContent(
    content,
    ext === '.json' ? 'json' : 'csv',
  );
  return importEvidenceRecords(type, rawRecords, sequelize);
}
