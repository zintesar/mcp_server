import {
  sanitizeGatewayLogRow,
  sanitizePayoutConnectorStatus,
  sanitizePayoutConnectorSummary,
} from './uat-admin.sanitizer';

describe('UAT Admin Sanitizer', () => {
  it('allows only safe payout connector summary fields and drops sensitive/unknown fields', () => {
    const sanitized = sanitizePayoutConnectorSummary({
      id: 101,
      connector_code: 'EXAMPLE_BANK_REST',
      connector_name: 'Example Bank Payout',
      provider_name: 'Example Bank Ltd',
      protocol_type: 'REST',
      environment: 'PRODUCTION',
      status: 'ACTIVE',
      active_version: 2,
      has_pending_approval: true,
      credentials_count: 1,
      versions: [
        {
          config_json: '{"endpoint":"https://secret.internal/pay"}',
          creator_email: 'admin@example.com',
        },
      ],
      credentials: [
        {
          credential_alias: 'prod_key',
          vault_path: '/secret/nec/prod',
        },
      ],
      active_version_obj: { config_json: '{}' },
      pending_version_obj: { config_json: '{}' },
    });

    expect(sanitized).toEqual({
      id: 101,
      connector_code: 'EXAMPLE_BANK_REST',
      connector_name: 'Example Bank Payout',
      provider_name: 'Example Bank Ltd',
      protocol_type: 'REST',
      environment: 'PRODUCTION',
      status: 'ACTIVE',
      active_version: 2,
    });
    expect(JSON.stringify(sanitized)).not.toContain('config_json');
    expect(JSON.stringify(sanitized)).not.toContain('vault_path');
    expect(JSON.stringify(sanitized)).not.toContain('admin@example.com');
  });

  it('sanitizes partner status and strips active_flow and credentials', () => {
    const sanitized = sanitizePayoutConnectorStatus(
      {
        id: 101,
        connector_code: 'EXAMPLE_BANK_REST',
        connector_name: 'Example Bank Payout',
        provider_name: 'Example Bank Ltd',
        protocol_type: 'REST',
        environment: 'PRODUCTION',
        status: 'ACTIVE',
        active_version: 2,
        has_pending_approval: false,
        active_flow: { url: 'https://internal.partner/api' },
        credentials: [{ vault_path: '/secret/path' }],
      },
      {
        connector_id: 101,
        connector_code: 'EXAMPLE_BANK_REST',
        token: { is_cached: true, ttl_seconds: 1800 },
        credentials: { is_cached: true, ttl_seconds: 1800 },
      },
    );

    expect(sanitized).toEqual({
      id: 101,
      connector_code: 'EXAMPLE_BANK_REST',
      connector_name: 'Example Bank Payout',
      provider_name: 'Example Bank Ltd',
      protocol_type: 'REST',
      environment: 'PRODUCTION',
      status: 'ACTIVE',
      active_version: 2,
      has_pending_approval: false,
      token_cache: {
        is_cached: true,
        ttl_seconds: 1800,
      },
    });
    expect(JSON.stringify(sanitized)).not.toContain('active_flow');
    expect(JSON.stringify(sanitized)).not.toContain('vault_path');
  });

  it('sanitizes gateway log rows and strips api_url, ref_id, and bodies', () => {
    const sanitized = sanitizeGatewayLogRow({
      id: 9001,
      created_at: '2026-01-15T10:30:00.000Z',
      service_name: 'ExamplePartner',
      api_name: 'CreatePayout',
      status: '200',
      retry: 0,
      api_url: 'https://partner.internal/v1/payout?token=abc',
      ref_id: 'TXN-99887766',
      request_body: '{"account":"123456"}',
      response_body: '{"ok":true}',
    });

    expect(sanitized).toEqual({
      id: 9001,
      created_at: '2026-01-15T10:30:00.000Z',
      service_name: 'ExamplePartner',
      api_name: 'CreatePayout',
      status: '200',
      retry: 0,
    });
    expect(JSON.stringify(sanitized)).not.toContain('api_url');
    expect(JSON.stringify(sanitized)).not.toContain('TXN-99887766');
    expect(JSON.stringify(sanitized)).not.toContain('request_body');
  });
});
