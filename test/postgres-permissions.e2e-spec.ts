import * as fs from 'node:fs/promises';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { SignJWT } from 'jose';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from '../src/config/constants';
import {
  parsePostgresTestAdminUrl,
  resolvePostgresSetupSqlPath,
} from '../src/config/database/postgres-test-config';
import { AuditLogModel } from '../src/models/audit-log.model';
import { EvidenceDefectModel } from '../src/models/evidence-defect.model';
import { EvidenceTestRunModel } from '../src/models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../src/models/evidence-uat-case.model';

describe('PostgreSQL nec_mcp_server Permissions (e2e)', () => {
  let adminSequelize: Sequelize;
  let serverSequelize: Sequelize;
  let app: INestApplication;
  let client: Client;
  let transport: StreamableHTTPClientTransport;

  beforeAll(async () => {
    const { adminUrl, hostname, port, dbName } = parsePostgresTestAdminUrl(
      process.env.TEST_POSTGRES_ADMIN_URL,
    );
    const serverPass =
      process.env.TEST_POSTGRES_SERVER_PASS || 'nec_mcp_server_test_pass';

    adminSequelize = new Sequelize(adminUrl, { logging: false });
    await adminSequelize.authenticate();

    const setupSql = await fs.readFile(resolvePostgresSetupSqlPath(), 'utf8');
    await adminSequelize.query(setupSql);
    await adminSequelize.query(
      `ALTER ROLE nec_mcp_server WITH PASSWORD '${serverPass.replace(/'/g, "''")}'`,
    );
    await adminSequelize.query(
      'TRUNCATE audit_logs, evidence_defects, evidence_uat_cases, evidence_test_runs RESTART IDENTITY',
    );
    await adminSequelize.query(
      `INSERT INTO evidence_defects (system_id, severity, title, status, description, source, recorded_at)
       VALUES ('NEC-07', 'high', 'Postgres seeded defect', 'open', 'Seeded by admin', 'pg-test', NOW())`,
    );

    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const issuer = 'https://auth.example.com/realms/nec';
    const resourceUri = 'http://127.0.0.1:3000/mcp';

    process.env.NODE_ENV = 'test';
    process.env.PORT = '3000';
    process.env.HOST = '127.0.0.1';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.DB_CONNECTION = 'postgres';
    process.env.DB_HOST = hostname;
    process.env.DB_PORT = port;
    process.env.DB_USER = 'nec_mcp_server';
    process.env.DB_PASS = serverPass;
    process.env.DB_NAME_TEST = dbName;
    process.env.MCP_RESOURCE_URI = resourceUri;
    process.env.OIDC_ISSUER = issuer;
    process.env.OIDC_PUBLIC_KEY_PEM = publicKey;
    process.env.MCP_BLOCK_ALL_AGENTS = 'false';
    process.env.MCP_AGENT_POLICIES = JSON.stringify({
      'agent-pg': {
        allowedTools: ['list_open_defects'],
        allowedSystems: ['NEC-07'],
        scopes: ['mcp:read'],
      },
    });

    const signingKey = createPrivateKey(privateKey);
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      azp: 'agent-pg',
      scope: 'mcp:read',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-pg')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(signingKey);

    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.listen(0, '127.0.0.1');
    serverSequelize = app.get<Sequelize>(DATABASE_CONNECTION);

    const address = app.getHttpServer().address() as AddressInfo;
    transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${address.port}/mcp`),
      {
        requestInit: {
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    );
    client = new Client(
      { name: 'nec-pg-e2e-client', version: '0.1.0' },
      { capabilities: {} },
    );
    await client.connect(transport);
  });

  afterAll(async () => {
    if (transport) {
      await transport.close();
    }
    if (app) {
      await app.close();
    }
    if (adminSequelize) {
      await adminSequelize.close();
    }
  });

  it('allows nec_mcp_server to read evidence and insert audit_logs without SELECT on audit_logs', async () => {
    const res = await client.callTool({
      name: 'list_open_defects',
      arguments: { system_id: 'NEC-07' },
    });

    const data = res.structuredContent as {
      status: string;
      items: Array<{ title: string }>;
    };
    expect(data.status).toBe('available');
    expect(data.items[0].title).toBe('Postgres seeded defect');

    const [rows] = await adminSequelize.query(
      "SELECT agent_id, tool_name, decision FROM audit_logs WHERE agent_id = 'agent-pg'",
    );
    expect((rows as Array<Record<string, unknown>>).length).toBeGreaterThan(0);
  });

  it('denies INSERT/UPDATE/DELETE on evidence tables and SELECT on audit_logs for nec_mcp_server', async () => {
    expect(serverSequelize).toBeDefined();

    await expect(
      EvidenceDefectModel.create({
        system_id: 'NEC-07',
        severity: 'low',
        title: 'Unauthorized',
        status: 'open',
        source: 'test',
        recorded_at: new Date(),
      }),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      EvidenceUatCaseModel.create({
        system_id: 'NEC-03',
        case_key: 'UAT-999',
        title: 'Unauthorized',
        status: 'passed',
        evidence_ref: 'ref',
        source: 'test',
        recorded_at: new Date(),
      }),
    ).rejects.toThrow(/permission denied/i);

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
    ).rejects.toThrow(/permission denied/i);

    await expect(
      serverSequelize.query(
        "UPDATE evidence_defects SET status = 'closed' WHERE system_id = 'NEC-07'",
      ),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      serverSequelize.query(
        "DELETE FROM evidence_defects WHERE system_id = 'NEC-07'",
      ),
    ).rejects.toThrow(/permission denied/i);

    await expect(AuditLogModel.findAll()).rejects.toThrow(/permission denied/i);
  });
});
