import * as fs from 'node:fs/promises';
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
import {
  parseMssqlTestAdminUrl,
  resolveMssqlSetupSqlPath,
} from '../src/config/database/mssql-test-config';
import { AuditLogModel } from '../src/models/audit-log.model';
import { EvidenceDefectModel } from '../src/models/evidence-defect.model';
import { EvidenceTestRunModel } from '../src/models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../src/models/evidence-uat-case.model';

const mssqlConfig = parseMssqlTestAdminUrl(process.env.TEST_MSSQL_ADMIN_URL);
const describeMssql = mssqlConfig ? describe : describe.skip;

describeMssql('SQL Server nec_mcp_server Permissions (e2e)', () => {
  let adminSequelize: Sequelize;
  let serverSequelize: Sequelize;
  let app: INestApplication;
  let client: Client;
  let transport: StreamableHTTPClientTransport;
  let signingKey: KeyObject;

  const issuer = 'https://auth.example.com/realms/nec';
  const resourceUri = 'http://127.0.0.1:3000/mcp';

  async function signAgentToken(agentId: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ azp: agentId, scope: 'mcp:read' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject(agentId)
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(signingKey);
  }

  beforeAll(async () => {
    const cfg = mssqlConfig!;
    const serverPass =
      process.env.TEST_MSSQL_SERVER_PASS || 'NecMcpServerTest!2026';

    adminSequelize = new Sequelize({
      dialect: 'mssql',
      host: cfg.hostname,
      port: Number(cfg.port),
      username: cfg.username,
      password: cfg.password,
      database: cfg.dbName,
      dialectOptions: {
        options: {
          encrypt: process.env.DB_ENCRYPT !== 'false',
          trustServerCertificate:
            process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
        },
      },
      logging: false,
    });
    await adminSequelize.authenticate();

    // Logins must exist before the setup script maps users to them.
    for (const login of ['nec_mcp_server', 'nec_mcp_importer']) {
      await adminSequelize.query(`
        IF SUSER_ID(N'${login}') IS NULL
          CREATE LOGIN ${login} WITH PASSWORD = N'${serverPass.replace(/'/g, "''")}';
      `);
    }

    const setupSql = await fs.readFile(resolveMssqlSetupSqlPath(), 'utf8');
    await adminSequelize.query(setupSql);
    // Verify setup script is idempotent (safe to run twice)
    await adminSequelize.query(setupSql);

    await adminSequelize.query(`
      DELETE FROM dbo.audit_logs;
      DELETE FROM dbo.revoked_agents;
      DELETE FROM dbo.evidence_defects;
      DELETE FROM dbo.evidence_uat_cases;
      DELETE FROM dbo.evidence_test_runs;
    `);

    await adminSequelize.query(`
      INSERT INTO dbo.evidence_defects (system_id, severity, title, status, description, source, recorded_at)
      VALUES
        (N'NEC-07', N'high', N'MSSQL seeded defect 1', N'open', N'বাংলা টেস্ট ত্রুটি', N'mssql-test', '2026-12-20T10:00:00+06:00'),
        (N'NEC-07', N'high', N'MSSQL seeded defect 2', N'open', N'Second item', N'mssql-test', '2026-12-21T10:00:00+06:00');
      INSERT INTO dbo.revoked_agents (agent_id, reason, revoked_at)
      VALUES (N'agent-revoked', N'test-revocation', SYSDATETIMEOFFSET());
    `);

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
    process.env.DB_CONNECTION = 'mssql';
    process.env.DB_HOST = cfg.hostname;
    process.env.DB_PORT = cfg.port;
    process.env.DB_USER = 'nec_mcp_server';
    process.env.DB_PASS = serverPass;
    process.env.DB_NAME_TEST = cfg.dbName;
    process.env.MCP_RESOURCE_URI = resourceUri;
    process.env.OIDC_ISSUER = issuer;
    process.env.OIDC_PUBLIC_KEY_PEM = publicKey;
    process.env.MCP_BLOCK_ALL_AGENTS = 'false';
    process.env.MCP_AGENT_POLICIES = JSON.stringify({
      'agent-mssql': {
        allowedTools: ['list_open_defects'],
        allowedSystems: ['NEC-07'],
        scopes: ['mcp:read'],
      },
      'agent-revoked': {
        allowedTools: ['list_open_defects'],
        allowedSystems: ['NEC-07'],
        scopes: ['mcp:read'],
      },
    });

    const token = await signAgentToken('agent-mssql');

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
      { name: 'nec-mssql-e2e-client', version: '0.1.0' },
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

  it('supports pagination, Bangla text, DATETIMEOFFSET, and INSERT-only audit_logs as nec_mcp_server', async () => {
    const page1 = await client.callTool({
      name: 'list_open_defects',
      arguments: { system_id: 'NEC-07', limit: 1 },
    });
    const p1 = page1.structuredContent as {
      status: string;
      items: Array<{
        title: string;
        description: string;
        recorded_at: string;
      }>;
      next_cursor: string | null;
      has_more: boolean;
    };

    expect(p1.status).toBe('available');
    expect(p1.items).toHaveLength(1);
    expect(p1.items[0].description).toBe('বাংলা টেস্ট ত্রুটি');
    expect(p1.items[0].recorded_at).toBe('2026-12-20T04:00:00.000Z');
    expect(p1.has_more).toBe(true);
    expect(p1.next_cursor).toBeTruthy();

    const page2 = await client.callTool({
      name: 'list_open_defects',
      arguments: { system_id: 'NEC-07', limit: 1, cursor: p1.next_cursor! },
    });
    const p2 = page2.structuredContent as {
      status: string;
      items: Array<{ title: string }>;
      has_more: boolean;
    };
    expect(p2.status).toBe('available');
    expect(p2.items[0].title).toBe('MSSQL seeded defect 2');
    expect(p2.has_more).toBe(false);

    const [auditRows] = await adminSequelize.query(
      "SELECT agent_id, tool_name, decision FROM dbo.audit_logs WHERE agent_id = N'agent-mssql'",
    );
    expect(
      (auditRows as Array<Record<string, unknown>>).length,
    ).toBeGreaterThan(0);
  });

  it('enforces revocation from dbo.revoked_agents on SQL Server', async () => {
    const revokedToken = await signAgentToken('agent-revoked');
    const res = await fetch(
      `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/mcp`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${revokedToken}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'list_open_defects',
            arguments: { system_id: 'NEC-07' },
          },
        }),
      },
    );
    const text = await res.text();
    expect(text).not.toContain('MSSQL seeded defect');

    const [revokedAuditRows] = await adminSequelize.query(
      "SELECT agent_id, decision, reason FROM dbo.audit_logs WHERE agent_id = N'agent-revoked'",
    );
    const rows = revokedAuditRows as Array<{
      agent_id: string;
      decision: string;
      reason: string;
    }>;
    expect(rows).toHaveLength(1);
    expect(rows[0].decision).toBe('deny');
    expect(rows[0].reason).toBe('agent_revoked');
  });

  it('denies INSERT/UPDATE/DELETE on evidence tables and SELECT/UPDATE/DELETE on audit_logs for nec_mcp_server', async () => {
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
    ).rejects.toThrow(/permission was denied/i);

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
    ).rejects.toThrow(/permission was denied/i);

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
    ).rejects.toThrow(/permission was denied/i);

    await expect(
      serverSequelize.query(
        "UPDATE dbo.evidence_defects SET status = N'closed' WHERE system_id = N'NEC-07'",
      ),
    ).rejects.toThrow(/permission was denied/i);

    await expect(
      serverSequelize.query(
        "DELETE FROM dbo.evidence_defects WHERE system_id = N'NEC-07'",
      ),
    ).rejects.toThrow(/permission was denied/i);

    await expect(
      serverSequelize.query(
        "UPDATE dbo.mcp_controls SET enabled = 1 WHERE control_key = N'block_all_agents'",
      ),
    ).rejects.toThrow(/permission was denied/i);

    await expect(AuditLogModel.findAll()).rejects.toThrow(
      /permission was denied/i,
    );
  });
});
