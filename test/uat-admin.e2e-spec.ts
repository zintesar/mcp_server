import { jest } from '@jest/globals';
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
import {
  UAT_ADMIN_FETCH,
  UatAdminClient,
  type UatFetchFn,
} from '../src/modules/uat-admin/uat-admin.client';

describe('MCP UAT Admin Tools (e2e)', () => {
  let app: INestApplication;
  let client: Client;
  let transport: StreamableHTTPClientTransport;
  let signingKey: KeyObject;
  let uatClient: UatAdminClient;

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
    process.env.UAT_ADMIN_BASE_URL = 'http://localhost:5001/necdbweb';
    process.env.UAT_ADMIN_TOKEN_PATH = '/auth/mcp-token';
    process.env.UAT_ADMIN_USERNAME = 'mcpuser';
    process.env.UAT_ADMIN_PASSWORD = 'test-password';
    process.env.UAT_ADMIN_SYSTEM_ID = 'NEC-03';
    process.env.MCP_AGENT_POLICIES = JSON.stringify({
      'agent-uat': {
        allowedTools: [
          'get_service_health',
          'list_partners',
          'get_partner_status',
          'get_sanitised_logs',
        ],
        allowedSystems: ['NEC-03'],
        scopes: ['mcp:read'],
      },
    });

    const mockFetch = jest.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/auth/mcp-token')) {
        return new Response(
          JSON.stringify({
            issuccess: true,
            statusCode: 200,
            payload: {
              access_token: 'uat-90d-token',
              expires_in_seconds: 7776000,
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/payout-connectors/101/cache-status')) {
        return new Response(
          JSON.stringify({
            issuccess: true,
            statusCode: 200,
            payload: {
              connector_id: 101,
              connector_code: 'EXAMPLE_BANK_REST',
              token: { is_cached: true, ttl_seconds: 1800 },
              credentials: { is_cached: true, ttl_seconds: 1800 },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/payout-connectors/101')) {
        return new Response(
          JSON.stringify({
            issuccess: true,
            statusCode: 200,
            payload: {
              id: 101,
              connector_code: 'EXAMPLE_BANK_REST',
              connector_name: 'Example Bank Payout',
              provider_name: 'Example Bank Ltd',
              protocol_type: 'REST',
              environment: 'PRODUCTION',
              status: 'ACTIVE',
              active_version: 2,
              has_pending_approval: false,
              active_flow: { secret_url: 'https://internal.example/pay' },
              credentials: [{ vault_path: '/secret/nec/101' }],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/payout-connectors')) {
        return new Response(
          JSON.stringify({
            issuccess: true,
            statusCode: 200,
            payload: [
              {
                id: 101,
                connector_code: 'EXAMPLE_BANK_REST',
                connector_name: 'Example Bank Payout',
                provider_name: 'Example Bank Ltd',
                protocol_type: 'REST',
                environment: 'PRODUCTION',
                status: 'ACTIVE',
                active_version: 2,
                versions: [{ creator_email: 'admin@example.com' }],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/gateway-logs')) {
        return new Response(
          JSON.stringify({
            issuccess: true,
            statusCode: 200,
            payload: {
              rows: [
                {
                  id: 9001,
                  created_at: '2026-01-15T10:30:00.000Z',
                  service_name: 'ExamplePartner',
                  api_name: 'CreatePayout',
                  status: '200',
                  retry: 0,
                  api_url: 'https://partner.internal/pay',
                  ref_id: 'TXN-SECRET-123',
                },
              ],
              total: 1,
              page: 1,
              limit: 20,
              totalPages: 1,
            },
          }),
          { status: 200 },
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      azp: 'agent-uat',
      scope: 'mcp:read',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-uat')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(signingKey);

    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(UAT_ADMIN_FETCH)
      .useValue(mockFetch as unknown as UatFetchFn)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.listen(0, '127.0.0.1');
    uatClient = moduleFixture.get(UatAdminClient);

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
        name: 'nec-uat-e2e-client',
        version: '0.1.0',
      },
      {
        capabilities: {},
      },
    );
    await client.connect(transport);
  });

  afterAll(async () => {
    await transport?.close();
    await app?.close();
  });

  it('returns not_available for get_service_health until upstream endpoint exists', async () => {
    const res = await client.callTool({
      name: 'get_service_health',
      arguments: {},
    });
    const body = res.structuredContent as Record<string, unknown>;
    expect(body.status).toBe('not_available');
    expect(body.system_id).toBe('NEC-03');
  });

  it('lists sanitized partners via list_partners', async () => {
    const res = await client.callTool({
      name: 'list_partners',
      arguments: {},
    });
    const body = res.structuredContent as Record<string, unknown>;
    expect(body.status).toBe('available');
    expect(JSON.stringify(body)).not.toContain('creator_email');
    expect(body.items).toEqual([
      {
        id: 101,
        connector_code: 'EXAMPLE_BANK_REST',
        connector_name: 'Example Bank Payout',
        provider_name: 'Example Bank Ltd',
        protocol_type: 'REST',
        environment: 'PRODUCTION',
        status: 'ACTIVE',
        active_version: 2,
      },
    ]);
  });

  it('returns sanitized partner status via get_partner_status', async () => {
    const res = await client.callTool({
      name: 'get_partner_status',
      arguments: { partner_id: 101 },
    });
    const body = res.structuredContent as Record<string, unknown>;
    expect(body.status).toBe('available');
    expect(JSON.stringify(body)).not.toContain('secret_url');
    expect(JSON.stringify(body)).not.toContain('vault_path');
    expect((body.partner as Record<string, unknown>).token_cache).toEqual({
      is_cached: true,
      ttl_seconds: 1800,
    });
  });

  it('returns sanitized logs via get_sanitised_logs', async () => {
    const res = await client.callTool({
      name: 'get_sanitised_logs',
      arguments: {},
    });
    const body = res.structuredContent as Record<string, unknown>;
    expect(body.status).toBe('available');
    expect(JSON.stringify(body)).not.toContain('TXN-SECRET-123');
    expect(JSON.stringify(body)).not.toContain('partner.internal');
  });

  it('rejects non-allowlisted paths on UatAdminClient', async () => {
    await expect(
      uatClient.getJson('/payout-connectors/101/credentials'),
    ).rejects.toMatchObject({ code: 'path_not_allowed' });
    await expect(
      uatClient.getJson('/end-users/otps/test@example.com'),
    ).rejects.toMatchObject({ code: 'path_not_allowed' });
  });
});
