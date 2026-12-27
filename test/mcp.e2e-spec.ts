import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { SignJWT } from 'jose';

interface SystemEntry {
  system_id: string;
  name: string;
  status: string;
  sample_data: boolean;
}

describe('MCP Endpoint (e2e)', () => {
  let app: INestApplication;
  let client: Client;
  let transport: StreamableHTTPClientTransport;

  beforeAll(async () => {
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
    process.env.DB_CONNECTION = 'sqlite';
    process.env.DB_STORAGE = ':memory:';
    process.env.MCP_RESOURCE_URI = resourceUri;
    process.env.OIDC_ISSUER = issuer;
    process.env.OIDC_PUBLIC_KEY_PEM = publicKey;
    process.env.MCP_BLOCK_ALL_AGENTS = 'false';
    process.env.MCP_REVOKED_AGENTS = '';
    process.env.MCP_AGENT_POLICIES = JSON.stringify({
      'agent-e2e': {
        allowedTools: ['list_systems'],
        allowedSystems: ['NEC-01', 'NEC-03', 'NEC-07'],
        scopes: ['mcp:read'],
      },
    });

    const { createPrivateKey } = await import('node:crypto');
    const signingKey = createPrivateKey(privateKey);
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      azp: 'agent-e2e',
      scope: 'mcp:read',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-e2e')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(signingKey);

    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.listen(0, '127.0.0.1');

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
        name: 'nec-mcp-e2e-client',
        version: '0.1.0',
      },
      {
        capabilities: {},
      },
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
  });

  it('lists the list_systems tool over Streamable HTTP', async () => {
    const result = await client.listTools();
    const toolNames = result.tools.map((tool) => tool.name);

    expect(toolNames).toContain('list_systems');

    const listSystemsTool = result.tools.find(
      (tool) => tool.name === 'list_systems',
    );
    expect(listSystemsTool?.annotations?.readOnlyHint).toBe(true);
  });

  it('calls list_systems and returns NEC-01..NEC-15 with expected statuses', async () => {
    const result = await client.callTool({
      name: 'list_systems',
      arguments: {},
    });

    expect(result.isError).toBeFalsy();

    const structured = result.structuredContent as
      | { systems: SystemEntry[]; sample_data: boolean; note: string }
      | undefined;
    expect(structured).toBeDefined();
    expect(structured?.sample_data).toBe(true);
    expect(structured?.systems).toHaveLength(15);

    const byId = new Map(
      structured!.systems.map((entry) => [entry.system_id, entry]),
    );

    for (let i = 1; i <= 15; i += 1) {
      const id = `NEC-${String(i).padStart(2, '0')}`;
      const entry = byId.get(id);
      expect(entry).toBeDefined();
      expect(entry?.sample_data).toBe(true);

      if (id === 'NEC-01' || id === 'NEC-03' || id === 'NEC-07') {
        expect(entry?.status).toBe('hosted access only');
      } else {
        expect(entry?.status).toBe('not yet assessed');
      }
    }
  });
});
