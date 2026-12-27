import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import {
  createPrivateKey,
  generateKeyPairSync,
  type KeyObject,
} from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { SignJWT } from 'jose';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from '../src/config/constants';
import { AuditLogModel } from '../src/models/audit-log.model';
import { EvidenceDefectModel } from '../src/models/evidence-defect.model';
import { EvidenceTestRunModel } from '../src/models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../src/models/evidence-uat-case.model';

describe('MCP Evidence Tools & DB Permissions (e2e)', () => {
  let app: INestApplication;
  let client: Client;
  let transport: StreamableHTTPClientTransport;
  let sequelize: Sequelize;
  let signingKey: KeyObject;

  const issuer = 'https://auth.example.com/realms/nec';
  const resourceUri = 'http://127.0.0.1:3000/mcp';

  beforeAll(async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    signingKey = createPrivateKey(privateKey);

    process.env.NODE_ENV = 'test';
    process.env.PORT = '3000';
    process.env.HOST = '127.0.0.1';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.DB_CONNECTION = 'sqlite';
    process.env.DB_STORAGE = ':memory:';
    process.env.MCP_RESOURCE_URI = resourceUri;
    process.env.OIDC_ISSUER = issuer;
    process.env.OIDC_PUBLIC_KEY_PEM = publicKey;
    process.env.MCP_BLOCK_ALL_AGENTS = 'false';
    process.env.MCP_REVOKED_AGENTS = '';
    process.env.MCP_AGENT_POLICIES = JSON.stringify({
      'agent-evidence': {
        allowedTools: [
          'list_systems',
          'list_open_defects',
          'get_uat_status',
          'get_test_results',
        ],
        allowedSystems: ['NEC-01', 'NEC-03', 'NEC-07'],
        scopes: ['mcp:read'],
      },
    });

    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      azp: 'agent-evidence',
      scope: 'mcp:read',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-evidence')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(signingKey);

    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.listen(0, '127.0.0.1');

    sequelize = app.get<Sequelize>(DATABASE_CONNECTION);

    const address = app.getHttpServer().address() as AddressInfo;
    const mcpUrl = new URL(`http://127.0.0.1:${address.port}/mcp`);

    transport = new StreamableHTTPClientTransport(mcpUrl, {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
    client = new Client(
      {
        name: 'nec-evidence-e2e-client',
        version: '0.1.0',
      },
      {
        capabilities: {},
      },
    );

    await client.connect(transport);
  });

  beforeEach(async () => {
    await EvidenceDefectModel.destroy({ where: {} });
    await EvidenceUatCaseModel.destroy({ where: {} });
    await EvidenceTestRunModel.destroy({ where: {} });
    await AuditLogModel.destroy({ where: {} });
  });

  afterAll(async () => {
    if (transport) {
      await transport.close();
    }
    if (app) {
      await app.close();
    }
  });

  it('lists all three evidence tools with readOnlyHint', async () => {
    const toolsResult = await client.listTools();
    const byName = new Map(toolsResult.tools.map((t) => [t.name, t]));

    expect(byName.has('list_open_defects')).toBe(true);
    expect(byName.has('get_uat_status')).toBe(true);
    expect(byName.has('get_test_results')).toBe(true);

    expect(byName.get('list_open_defects')?.annotations?.readOnlyHint).toBe(
      true,
    );
    expect(byName.get('get_uat_status')?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get('get_test_results')?.annotations?.readOnlyHint).toBe(
      true,
    );
  });

  it('returns not_available (never an empty list) when evidence is missing', async () => {
    const defects = await client.callTool({
      name: 'list_open_defects',
      arguments: { system_id: 'NEC-07' },
    });
    expect(defects.structuredContent).toEqual({
      status: 'not_available',
      message: 'not_available',
    });

    const uat = await client.callTool({
      name: 'get_uat_status',
      arguments: { system_id: 'NEC-03' },
    });
    expect(uat.structuredContent).toEqual({
      status: 'not_available',
      message: 'not_available',
    });

    const runs = await client.callTool({
      name: 'get_test_results',
      arguments: { system_id: 'NEC-01' },
    });
    expect(runs.structuredContent).toEqual({
      status: 'not_available',
      message: 'not_available',
    });
  });

  it('returns paginated open defects with source and recorded_at, excluding resolved/closed', async () => {
    await EvidenceDefectModel.bulkCreate([
      {
        system_id: 'NEC-07',
        severity: 'high',
        title: 'Sample defect 1',
        status: 'open',
        description: 'First open defect',
        source: 'sample-portal-qa',
        recorded_at: new Date('2026-12-20T10:00:00Z'),
      },
      {
        system_id: 'NEC-07',
        severity: 'high',
        title: 'Sample defect 2',
        status: 'in_progress',
        description: 'Second open defect',
        source: 'sample-portal-qa',
        recorded_at: new Date('2026-12-21T10:00:00Z'),
      },
      {
        system_id: 'NEC-07',
        severity: 'high',
        title: 'Sample resolved defect',
        status: 'resolved',
        description: 'Should not appear',
        source: 'sample-portal-qa',
        recorded_at: new Date('2026-12-22T10:00:00Z'),
      },
    ]);

    const page1 = await client.callTool({
      name: 'list_open_defects',
      arguments: { system_id: 'NEC-07', severity: 'high', limit: 1 },
    });
    const p1 = page1.structuredContent as {
      status: string;
      items: Array<Record<string, unknown>>;
      next_cursor: string | null;
      has_more: boolean;
    };

    expect(p1.status).toBe('available');
    expect(p1.items).toHaveLength(1);
    expect(p1.has_more).toBe(true);
    expect(p1.next_cursor).toBeTruthy();
    expect(p1.items[0].source).toBe('sample-portal-qa');
    expect(p1.items[0].recorded_at).toBe('2026-12-20T10:00:00.000Z');

    const page2 = await client.callTool({
      name: 'list_open_defects',
      arguments: {
        system_id: 'NEC-07',
        severity: 'high',
        limit: 1,
        cursor: p1.next_cursor!,
      },
    });
    const p2 = page2.structuredContent as {
      status: string;
      items: Array<Record<string, unknown>>;
      next_cursor: string | null;
      has_more: boolean;
    };

    expect(p2.status).toBe('available');
    expect(p2.items).toHaveLength(1);
    expect(p2.items[0].title).toBe('Sample defect 2');
    expect(p2.has_more).toBe(false);
    expect(p2.next_cursor).toBeNull();
  });

  it('returns UAT status and test results with source and recorded_at', async () => {
    await EvidenceUatCaseModel.create({
      system_id: 'NEC-03',
      case_key: 'UAT-101',
      title: 'Sample admin portal RBAC check',
      status: 'passed',
      evidence_ref: 'evidence://uat/101',
      source: 'sample-uat-log',
      recorded_at: new Date('2026-12-22T09:30:00Z'),
    });

    await EvidenceTestRunModel.create({
      system_id: 'NEC-01',
      suite_name: 'sample-mobile-smoke',
      status: 'passed',
      passed_count: 12,
      failed_count: 0,
      skipped_count: 1,
      evidence_ref: 'evidence://runs/001',
      source: 'sample-ci-export',
      recorded_at: new Date('2026-12-23T14:15:00Z'),
    });

    const uatRes = await client.callTool({
      name: 'get_uat_status',
      arguments: { system_id: 'NEC-03' },
    });
    const uatData = uatRes.structuredContent as {
      status: string;
      items: Array<Record<string, unknown>>;
    };
    expect(uatData.status).toBe('available');
    expect(uatData.items[0]).toMatchObject({
      system_id: 'NEC-03',
      case_key: 'UAT-101',
      status: 'passed',
      evidence_ref: 'evidence://uat/101',
      source: 'sample-uat-log',
      recorded_at: '2026-12-22T09:30:00.000Z',
    });

    const runsRes = await client.callTool({
      name: 'get_test_results',
      arguments: { system_id: 'NEC-01' },
    });
    const runsData = runsRes.structuredContent as {
      status: string;
      items: Array<Record<string, unknown>>;
    };
    expect(runsData.status).toBe('available');
    expect(runsData.items[0]).toMatchObject({
      system_id: 'NEC-01',
      suite_name: 'sample-mobile-smoke',
      passed_count: 12,
      failed_count: 0,
      skipped_count: 1,
      source: 'sample-ci-export',
      recorded_at: '2026-12-23T14:15:00.000Z',
    });
  });

  it('enforces database least-privilege: server cannot modify evidence, only insert audit_logs', async () => {
    const tables = [
      'evidence_defects',
      'evidence_uat_cases',
      'evidence_test_runs',
    ];
    for (const table of tables) {
      await sequelize.query(`
        CREATE TRIGGER IF NOT EXISTS deny_insert_${table}
        BEFORE INSERT ON ${table}
        BEGIN
          SELECT RAISE(ABORT, 'READ_ONLY_EVIDENCE_ROLE');
        END;
      `);
      await sequelize.query(`
        CREATE TRIGGER IF NOT EXISTS deny_update_${table}
        BEFORE UPDATE ON ${table}
        BEGIN
          SELECT RAISE(ABORT, 'READ_ONLY_EVIDENCE_ROLE');
        END;
      `);
      await sequelize.query(`
        CREATE TRIGGER IF NOT EXISTS deny_delete_${table}
        BEFORE DELETE ON ${table}
        BEGIN
          SELECT RAISE(ABORT, 'READ_ONLY_EVIDENCE_ROLE');
        END;
      `);
    }

    await expect(
      EvidenceDefectModel.create({
        system_id: 'NEC-07',
        severity: 'low',
        title: 'Unauthorized write',
        status: 'open',
        source: 'test',
        recorded_at: new Date(),
      }),
    ).rejects.toThrow();

    await expect(
      EvidenceUatCaseModel.create({
        system_id: 'NEC-03',
        case_key: 'UAT-999',
        title: 'Unauthorized write',
        status: 'passed',
        evidence_ref: 'ref',
        source: 'test',
        recorded_at: new Date(),
      }),
    ).rejects.toThrow();

    await expect(
      EvidenceTestRunModel.create({
        system_id: 'NEC-01',
        suite_name: 'unauthorized',
        status: 'passed',
        passed_count: 1,
        failed_count: 0,
        skipped_count: 0,
        source: 'test',
        recorded_at: new Date(),
      }),
    ).rejects.toThrow();

    // Server role CAN insert into audit_logs
    const auditRow = await AuditLogModel.create({
      agent_id: 'agent-evidence',
      tool_name: 'list_open_defects',
      system_id: 'NEC-07',
      decision: 'allow',
      reason: 'db_permission_check',
      timestamp: new Date(),
    });
    expect(auditRow.id).toBeDefined();

    for (const table of tables) {
      await sequelize.query(`DROP TRIGGER IF EXISTS deny_insert_${table};`);
      await sequelize.query(`DROP TRIGGER IF EXISTS deny_update_${table};`);
      await sequelize.query(`DROP TRIGGER IF EXISTS deny_delete_${table};`);
    }
  });
});
