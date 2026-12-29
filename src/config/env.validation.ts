import 'reflect-metadata';
import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

class EnvironmentVariables {
  @IsIn(['development', 'test', 'uat', 'production'])
  NODE_ENV: 'development' | 'test' | 'uat' | 'production';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number;

  @IsString()
  @IsNotEmpty()
  HOST: string;

  @IsString()
  @IsNotEmpty()
  CORS_ALLOWED_ORIGINS: string;

  @IsIn(['mssql', 'sqlite'])
  DB_CONNECTION: 'mssql' | 'sqlite';

  @ValidateIf((o) => o.DB_CONNECTION === 'sqlite')
  @IsString()
  @IsNotEmpty()
  DB_STORAGE?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql')
  @IsString()
  @IsNotEmpty()
  DB_HOST?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql')
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT?: number;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql')
  @IsString()
  @IsNotEmpty()
  DB_USER?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql')
  @IsString()
  @IsNotEmpty()
  DB_PASS?: string;

  @ValidateIf(
    (o) => o.DB_CONNECTION === 'mssql' && o.NODE_ENV === 'development',
  )
  @IsString()
  @IsNotEmpty()
  DB_NAME_DEVELOPMENT?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql' && o.NODE_ENV === 'test')
  @IsString()
  @IsNotEmpty()
  DB_NAME_TEST?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql' && o.NODE_ENV === 'uat')
  @IsString()
  @IsNotEmpty()
  DB_NAME_UAT?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'mssql' && o.NODE_ENV === 'production')
  @IsString()
  @IsNotEmpty()
  DB_NAME_PRODUCTION?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  DB_ENCRYPT?: 'true' | 'false' = 'true';

  @IsOptional()
  @IsIn(['true', 'false'])
  DB_TRUST_SERVER_CERTIFICATE?: 'true' | 'false' = 'false';

  @IsOptional()
  @IsString()
  SERVICE_NAME?: string;

  @IsString()
  @IsNotEmpty()
  MCP_RESOURCE_URI: string;

  @IsString()
  @IsNotEmpty()
  OIDC_ISSUER: string;

  @IsOptional()
  @IsString()
  OIDC_AUDIENCE?: string;

  @IsOptional()
  @IsString()
  OIDC_JWKS_URI?: string;

  @IsOptional()
  @IsString()
  OIDC_PUBLIC_KEY_PEM?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  MCP_BLOCK_ALL_AGENTS?: 'true' | 'false';

  @IsOptional()
  @IsString()
  MCP_REVOKED_AGENTS?: string;

  @IsOptional()
  @IsString()
  MCP_AGENT_POLICIES?: string;

  @IsOptional()
  @IsString()
  MCP_ALLOWED_HOSTS?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  MCP_RATE_LIMIT_MAX?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  MCP_RATE_LIMIT_WINDOW_MS?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(900)
  MCP_MAX_TOKEN_TTL_SECONDS?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  UAT_ADMIN_BASE_URL?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  UAT_ADMIN_TOKEN_PATH?: string = '/auth/mcp-token';

  @ValidateIf((o) => Boolean(o.UAT_ADMIN_BASE_URL))
  @IsString()
  @IsNotEmpty()
  UAT_ADMIN_USERNAME?: string;

  @ValidateIf((o) => Boolean(o.UAT_ADMIN_BASE_URL))
  @IsString()
  @IsNotEmpty()
  UAT_ADMIN_PASSWORD?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  UAT_ADMIN_TOKEN_VALIDITY_DAYS?: number = 90;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  UAT_ADMIN_SYSTEM_ID?: string = 'NEC-03';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(500)
  @Max(60000)
  UAT_ADMIN_TIMEOUT_MS?: number = 5000;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1024)
  @Max(10485760)
  UAT_ADMIN_MAX_RESPONSE_BYTES?: number = 1048576;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  LOG_FORWARD_URL?: string;

  @IsOptional()
  @IsIn(['error', 'warn', 'info', 'debug'])
  LOG_FORWARD_MIN_LEVEL?: 'error' | 'warn' | 'info' | 'debug' = 'warn';

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  ALERT_WEBHOOK_URL?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  ALERT_DENIAL_THRESHOLD?: number = 5;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(3600000)
  ALERT_DENIAL_WINDOW_MS?: number = 60000;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  if (
    (validatedConfig.NODE_ENV === 'uat' ||
      validatedConfig.NODE_ENV === 'production') &&
    validatedConfig.DB_CONNECTION === 'sqlite'
  ) {
    throw new Error(
      `Configuration validation failed: DB_CONNECTION cannot be sqlite when NODE_ENV=${validatedConfig.NODE_ENV}`,
    );
  }

  const isLocalOrTest =
    validatedConfig.NODE_ENV === 'development' ||
    validatedConfig.NODE_ENV === 'test';

  if (!isLocalOrTest) {
    if (validatedConfig.OIDC_PUBLIC_KEY_PEM?.trim()) {
      throw new Error(
        'Configuration validation failed: OIDC_PUBLIC_KEY_PEM is not allowed outside development or test',
      );
    }
    if (!validatedConfig.OIDC_JWKS_URI?.trim()) {
      throw new Error(
        'Configuration validation failed: OIDC_JWKS_URI is required outside development or test',
      );
    }
  }

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((err) => Object.values(err.constraints ?? {}).join(', '))
      .filter(Boolean)
      .join('; ');
    throw new Error(`Configuration validation failed: ${details}`);
  }

  return validatedConfig;
}
