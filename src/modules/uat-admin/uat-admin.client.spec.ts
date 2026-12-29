import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { UatAdminClient, UatAdminError, UatFetchFn } from './uat-admin.client';

describe('UatAdminClient', () => {
  const baseEnv: Record<string, unknown> = {
    UAT_ADMIN_BASE_URL: 'http://localhost:5001/necdbweb',
    UAT_ADMIN_TOKEN_PATH: '/auth/mcp-token',
    UAT_ADMIN_USERNAME: 'mcpuser',
    UAT_ADMIN_PASSWORD: 'test-password',
    UAT_ADMIN_TOKEN_VALIDITY_DAYS: 90,
    UAT_ADMIN_TIMEOUT_MS: 2000,
    UAT_ADMIN_MAX_RESPONSE_BYTES: 1024,
  };

  function createConfig(
    overrides: Record<string, unknown> = {},
  ): ConfigService {
    const merged = { ...baseEnv, ...overrides };
    return {
      get: <T>(key: string) => merged[key] as T | undefined,
    } as ConfigService;
  }

  function makeTokenResponse(
    token = 'jwt-token-1',
    expiresInSeconds = 7776000,
  ) {
    return new Response(
      JSON.stringify({
        issuccess: true,
        statusCode: 200,
        payload: {
          status: true,
          token_type: 'Bearer',
          access_token: token,
          token,
          expires_in_seconds: expiresInSeconds,
          expires_in_days: 90,
        },
        message: 'The request has succeeded',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }

  it('rejects non-allowlisted paths before making any network call', async () => {
    const fetchMock = jest.fn<ReturnType<UatFetchFn>, Parameters<UatFetchFn>>();
    const client = new UatAdminClient(
      createConfig(),
      fetchMock as unknown as UatFetchFn,
      ['/api/health'],
    );

    await expect(client.getJson('/api/admin/delete-all')).rejects.toMatchObject(
      {
        code: 'path_not_allowed',
      },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches 90-day token via form-urlencoded POST, caches it, and sends Bearer GET', async () => {
    const fetchMock = jest
      .fn<ReturnType<UatFetchFn>, Parameters<UatFetchFn>>()
      .mockResolvedValueOnce(makeTokenResponse('jwt-token-1'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'ok-2' }), { status: 200 }),
      );

    const client = new UatAdminClient(
      createConfig(),
      fetchMock as unknown as UatFetchFn,
      ['/api/health'],
    );

    const first = await client.getJson<{ status: string }>('/api/health');
    const second = await client.getJson<{ status: string }>('/api/health');

    expect(first).toEqual({ status: 'ok' });
    expect(second).toEqual({ status: 'ok-2' });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe('http://localhost:5001/necdbweb/auth/mcp-token');
    expect(tokenInit?.method).toBe('POST');
    expect(String(tokenInit?.body)).toContain('username=mcpuser');
    expect(String(tokenInit?.body)).toContain('validity_days=90');

    const [getUrl, getInit] = fetchMock.mock.calls[1];
    expect(getUrl).toBe('http://localhost:5001/necdbweb/api/health');
    expect(getInit?.method).toBe('GET');
    expect((getInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer jwt-token-1',
    );
  });

  it('refreshes the cached token once on HTTP 401', async () => {
    const fetchMock = jest
      .fn<ReturnType<UatFetchFn>, Parameters<UatFetchFn>>()
      .mockResolvedValueOnce(makeTokenResponse('stale-token'))
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(makeTokenResponse('fresh-token'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const client = new UatAdminClient(
      createConfig(),
      fetchMock as unknown as UatFetchFn,
      ['/api/health'],
    );

    const res = await client.getJson<{ ok: boolean }>('/api/health');
    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(
      (fetchMock.mock.calls[3][1]?.headers as Record<string, string>)
        .Authorization,
    ).toBe('Bearer fresh-token');
  });

  it('enforces response byte cap', async () => {
    const oversized = JSON.stringify({ data: 'x'.repeat(2048) });
    const fetchMock = jest
      .fn<ReturnType<UatFetchFn>, Parameters<UatFetchFn>>()
      .mockResolvedValueOnce(makeTokenResponse())
      .mockResolvedValueOnce(new Response(oversized, { status: 200 }));

    const client = new UatAdminClient(
      createConfig({ UAT_ADMIN_MAX_RESPONSE_BYTES: 256 }),
      fetchMock as unknown as UatFetchFn,
      ['/api/health'],
    );

    await expect(client.getJson('/api/health')).rejects.toThrow(UatAdminError);
  });

  it('fails cleanly when UAT_ADMIN_BASE_URL is not configured', async () => {
    const fetchMock = jest.fn<ReturnType<UatFetchFn>, Parameters<UatFetchFn>>();
    const client = new UatAdminClient(
      createConfig({ UAT_ADMIN_BASE_URL: undefined }),
      fetchMock as unknown as UatFetchFn,
      ['/api/health'],
    );

    await expect(client.getJson('/api/health')).rejects.toMatchObject({
      code: 'not_configured',
    });
  });
});
