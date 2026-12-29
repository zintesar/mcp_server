import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const validSqliteEnv = {
    NODE_ENV: 'test',
    PORT: '3000',
    HOST: '127.0.0.1',
    CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
    DB_CONNECTION: 'sqlite',
    DB_STORAGE: ':memory:',
    MCP_RESOURCE_URI: 'http://127.0.0.1:3000/mcp',
    OIDC_ISSUER: 'https://auth.example.com/realms/nec',
  };

  it('passes with valid sqlite configuration in non-production', () => {
    const result = validateEnv(validSqliteEnv);
    expect(result.PORT).toBe(3000);
    expect(result.DB_CONNECTION).toBe('sqlite');
  });

  it('refuses sqlite when NODE_ENV=production', () => {
    expect(() =>
      validateEnv({
        ...validSqliteEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/sqlite.*production/i);
  });

  it('passes with valid mssql configuration and defaults DB_ENCRYPT=true, DB_TRUST_SERVER_CERTIFICATE=false', () => {
    const result = validateEnv({
      NODE_ENV: 'production',
      PORT: '3000',
      HOST: '127.0.0.1',
      CORS_ALLOWED_ORIGINS: 'https://portal.example.com',
      DB_CONNECTION: 'mssql',
      DB_HOST: 'sql.internal',
      DB_PORT: '1433',
      DB_USER: 'nec_mcp_server',
      DB_PASS: 'placeholder-pass',
      DB_NAME_PRODUCTION: 'nec_mcp',
      MCP_RESOURCE_URI: 'https://mcp.example.com/mcp',
      OIDC_ISSUER: 'https://auth.example.com/realms/nec',
      OIDC_JWKS_URI:
        'https://auth.example.com/realms/nec/protocol/openid-connect/certs',
    });

    expect(result.DB_CONNECTION).toBe('mssql');
    expect(result.DB_ENCRYPT).toBe('true');
    expect(result.DB_TRUST_SERVER_CERTIFICATE).toBe('false');
  });

  it('fails when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow('Configuration validation failed');
  });

  it('fails when mssql is selected without database credentials', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        PORT: '3000',
        HOST: '127.0.0.1',
        CORS_ALLOWED_ORIGINS: 'https://portal.example.com',
        DB_CONNECTION: 'mssql',
        MCP_RESOURCE_URI: 'https://mcp.example.com/mcp',
        OIDC_ISSUER: 'https://auth.example.com/realms/nec',
      }),
    ).toThrow('Configuration validation failed');
  });

  it('requires UAT_ADMIN_USERNAME and UAT_ADMIN_PASSWORD when UAT_ADMIN_BASE_URL is set', () => {
    expect(() =>
      validateEnv({
        ...validSqliteEnv,
        UAT_ADMIN_BASE_URL: 'http://localhost:5001/necdbweb',
      }),
    ).toThrow('Configuration validation failed');

    const result = validateEnv({
      ...validSqliteEnv,
      UAT_ADMIN_BASE_URL: 'http://localhost:5001/necdbweb',
      UAT_ADMIN_USERNAME: 'mcpuser',
      UAT_ADMIN_PASSWORD: 'placeholder-password',
    });

    expect(result.UAT_ADMIN_TOKEN_PATH).toBe('/auth/mcp-token');
    expect(result.UAT_ADMIN_TOKEN_VALIDITY_DAYS).toBe(90);
    expect(result.UAT_ADMIN_TIMEOUT_MS).toBe(5000);
    expect(result.UAT_ADMIN_MAX_RESPONSE_BYTES).toBe(1048576);
  });

  it('requires OIDC_JWKS_URI and rejects OIDC_PUBLIC_KEY_PEM in production', () => {
    const prodBase = {
      NODE_ENV: 'production',
      PORT: '3000',
      HOST: '127.0.0.1',
      CORS_ALLOWED_ORIGINS: 'https://portal.example.com',
      DB_CONNECTION: 'mssql',
      DB_HOST: 'sql.internal',
      DB_PORT: '1433',
      DB_USER: 'nec_mcp_server',
      DB_PASS: 'placeholder-pass',
      DB_NAME_PRODUCTION: 'nec_mcp',
      MCP_RESOURCE_URI: 'https://mcp.example.com/mcp',
      OIDC_ISSUER: 'https://auth.example.com/realms/nec',
    };

    expect(() => validateEnv(prodBase)).toThrow(/OIDC_JWKS_URI is required/i);

    expect(() =>
      validateEnv({
        ...prodBase,
        OIDC_JWKS_URI:
          'https://auth.example.com/realms/nec/protocol/openid-connect/certs',
        OIDC_PUBLIC_KEY_PEM:
          '-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----',
      }),
    ).toThrow(/OIDC_PUBLIC_KEY_PEM is not allowed/i);
  });

  it('supports uat profile with mssql + DB_NAME_UAT + OIDC_JWKS_URI and refuses sqlite/local PEM', () => {
    const uatValid = {
      NODE_ENV: 'uat',
      PORT: '3000',
      HOST: '127.0.0.1',
      CORS_ALLOWED_ORIGINS: 'https://uat-portal.example.com',
      DB_CONNECTION: 'mssql',
      DB_HOST: 'sql-uat.internal',
      DB_PORT: '1433',
      DB_USER: 'nec_mcp_server',
      DB_PASS: 'placeholder-pass',
      DB_NAME_UAT: 'nec_mcp_uat',
      MCP_RESOURCE_URI: 'https://mcp-uat.example.com/mcp',
      OIDC_ISSUER: 'https://auth-uat.example.com/realms/nec',
      OIDC_JWKS_URI:
        'https://auth-uat.example.com/realms/nec/protocol/openid-connect/certs',
    };

    const result = validateEnv(uatValid);
    expect(result.NODE_ENV).toBe('uat');
    expect(result.DB_NAME_UAT).toBe('nec_mcp_uat');

    expect(() =>
      validateEnv({
        ...validSqliteEnv,
        NODE_ENV: 'uat',
        OIDC_JWKS_URI: uatValid.OIDC_JWKS_URI,
      }),
    ).toThrow(/sqlite.*uat/i);

    expect(() =>
      validateEnv({
        ...uatValid,
        OIDC_JWKS_URI: undefined,
      }),
    ).toThrow(/OIDC_JWKS_URI is required/i);

    expect(() =>
      validateEnv({
        ...uatValid,
        OIDC_PUBLIC_KEY_PEM:
          '-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----',
      }),
    ).toThrow(/OIDC_PUBLIC_KEY_PEM is not allowed/i);
  });
});
