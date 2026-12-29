import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { UatAdminClient } from './uat-admin.client';
import { UatAdminService } from './uat-admin.service';

describe('UatAdminService', () => {
  function createConfig(systemId = 'NEC-03'): ConfigService {
    return {
      get: (key: string) =>
        key === 'UAT_ADMIN_SYSTEM_ID' ? systemId : undefined,
    } as ConfigService;
  }

  it('returns not_available for getServiceHealth when no upstream health endpoint exists', () => {
    const client = {
      isConfigured: () => true,
      getJson: jest.fn(),
    } as unknown as UatAdminClient;

    const service = new UatAdminService(client, createConfig('NEC-03'));
    const res = service.getServiceHealth({}, ['NEC-03']);

    expect(res.status).toBe('not_available');
    expect(res.message).toBe('not_available');
    expect(res.system_id).toBe('NEC-03');
    expect(res.reason).toBe('health_endpoint_not_implemented_on_admin_service');
  });

  it('enforces allowedSystems scoping across all methods', async () => {
    const getJson = jest.fn();
    const client = {
      isConfigured: () => true,
      getJson,
    } as unknown as UatAdminClient;

    const service = new UatAdminService(client, createConfig('NEC-03'));

    const health = service.getServiceHealth({}, ['NEC-01']);
    const partners = await service.listPartners({}, ['NEC-01']);
    const status = await service.getPartnerStatus({ partner_id: 1 }, [
      'NEC-01',
    ]);
    const logs = await service.getSanitisedLogs({}, ['NEC-01']);

    expect(health.reason).toBe('system_not_in_agent_policy');
    expect(partners.status).toBe('not_available');
    expect(status.status).toBe('not_available');
    expect(logs.status).toBe('not_available');
    expect(getJson).not.toHaveBeenCalled();
  });

  it('paginates and sanitizes listPartners from /payout-connectors', async () => {
    const getJson = jest.fn<UatAdminClient['getJson']>().mockResolvedValue({
      issuccess: true,
      statusCode: 200,
      payload: [
        {
          id: 1,
          connector_code: 'P1',
          connector_name: 'Partner 1',
          provider_name: 'Bank 1',
          protocol_type: 'REST',
          environment: 'PRODUCTION',
          status: 'ACTIVE',
          active_version: 1,
          credentials: [{ vault_path: '/secret/1' }],
        },
        {
          id: 2,
          connector_code: 'P2',
          connector_name: 'Partner 2',
          provider_name: 'Bank 2',
          protocol_type: 'SOAP',
          environment: 'SANDBOX',
          status: 'ACTIVE',
          active_version: 3,
        },
      ],
    });
    const client = {
      isConfigured: () => true,
      getJson,
    } as unknown as UatAdminClient;

    const service = new UatAdminService(client, createConfig('NEC-03'));
    const page1 = await service.listPartners({ limit: 1 }, ['NEC-03']);

    expect(page1.status).toBe('available');
    expect(page1.items).toHaveLength(1);
    expect(page1.items?.[0].connector_code).toBe('P1');
    expect(page1.has_more).toBe(true);
    expect(page1.next_cursor).toBeTruthy();
    expect(JSON.stringify(page1)).not.toContain('vault_path');

    const page2 = await service.listPartners(
      { limit: 1, cursor: page1.next_cursor ?? undefined },
      ['NEC-03'],
    );
    expect(page2.items).toHaveLength(1);
    expect(page2.items?.[0].connector_code).toBe('P2');
    expect(page2.has_more).toBe(false);
  });

  it('routes Roots logs to /banking-providers/api-logs and strips api_url/ref_id', async () => {
    const getJson = jest.fn<UatAdminClient['getJson']>().mockResolvedValue({
      issuccess: true,
      statusCode: 200,
      payload: {
        rows: [
          {
            id: 55,
            created_at: '2026-01-15T10:30:00.000Z',
            service_name: 'Roots',
            api_name: 'CreateAccount',
            status: '200',
            retry: 0,
            api_url: 'https://roots.internal/api',
            ref_id: 'REF-123',
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    });
    const client = {
      isConfigured: () => true,
      getJson,
    } as unknown as UatAdminClient;

    const service = new UatAdminService(client, createConfig('NEC-03'));
    const res = await service.getSanitisedLogs({ service_name: 'Roots' }, [
      'NEC-03',
    ]);

    expect(getJson).toHaveBeenCalledWith(
      '/banking-providers/api-logs',
      expect.objectContaining({ service_name: 'Roots' }),
    );
    expect(res.status).toBe('available');
    expect(res.items).toEqual([
      {
        id: 55,
        created_at: '2026-01-15T10:30:00.000Z',
        service_name: 'Roots',
        api_name: 'CreateAccount',
        status: '200',
        retry: 0,
      },
    ]);
  });
});
