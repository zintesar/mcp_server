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
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production';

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

  @IsIn(['postgres', 'sqlite'])
  DB_CONNECTION: 'postgres' | 'sqlite';

  @ValidateIf((o) => o.DB_CONNECTION === 'sqlite')
  @IsString()
  @IsNotEmpty()
  DB_STORAGE?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'postgres')
  @IsString()
  @IsNotEmpty()
  DB_HOST?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'postgres')
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT?: number;

  @ValidateIf((o) => o.DB_CONNECTION === 'postgres')
  @IsString()
  @IsNotEmpty()
  DB_USER?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'postgres')
  @IsString()
  @IsNotEmpty()
  DB_PASS?: string;

  @ValidateIf(
    (o) => o.DB_CONNECTION === 'postgres' && o.NODE_ENV === 'development',
  )
  @IsString()
  @IsNotEmpty()
  DB_NAME_DEVELOPMENT?: string;

  @ValidateIf((o) => o.DB_CONNECTION === 'postgres' && o.NODE_ENV === 'test')
  @IsString()
  @IsNotEmpty()
  DB_NAME_TEST?: string;

  @ValidateIf(
    (o) => o.DB_CONNECTION === 'postgres' && o.NODE_ENV === 'production',
  )
  @IsString()
  @IsNotEmpty()
  DB_NAME_PRODUCTION?: string;

  @IsOptional()
  @IsString()
  SERVICE_NAME?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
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
