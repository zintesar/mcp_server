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

  it('passes with valid sqlite configuration', () => {
    const result = validateEnv(validSqliteEnv);
    expect(result.PORT).toBe(3000);
    expect(result.DB_CONNECTION).toBe('sqlite');
  });

  it('fails when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow('Configuration validation failed');
  });

  it('fails when postgres is selected without database credentials', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        PORT: '3000',
        HOST: '127.0.0.1',
        CORS_ALLOWED_ORIGINS: 'https://portal.example.com',
        DB_CONNECTION: 'postgres',
      }),
    ).toThrow('Configuration validation failed');
  });
});
