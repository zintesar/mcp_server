# Project Context: `nec-mcp-server`

## Overview
Read-only NestJS (`^12.7.3`) + TypeScript (`^6.0.0`) service targeting Node 24 (`Dockerfile`), serving as the Phase 1 clean starter for the NEC MCP Server.

## Path Aliases (`tsconfig.json`)
- `@config/*` -> `./src/config/*`
- `@middleware/*` -> `./src/middleware/*`
- `@models` / `@models/*` -> `./src/models/*`

## Core Subsystems
- **Configuration Validation** (`src/config/env.validation.ts`): Validates `NODE_ENV`, `PORT`, `HOST`, `CORS_ALLOWED_ORIGINS`, `DB_CONNECTION`, and database-specific variables at startup via `ConfigModule.forRoot({ validate: validateEnv })`.
- **Database** (`src/config/database/`): Sequelize (`sequelize-typescript`) supporting `postgres` and `sqlite` (local tests only). SQL logging (`sequelizeLogging`) never interpolates bind values.
- **Logging** (`src/config/winstonLog.ts`, `src/middleware/loggerMiddleware.ts`): Winston console + rotating file/DB transports (file/DB transports disabled when `NODE_ENV=test`). Request bodies and `Authorization` headers are never logged.
- **HTTP Hardening** (`src/main.ts`, `src/middleware/`): Explicit CORS origin allowlist via `CORS_ALLOWED_ORIGINS`, `NoSniffMiddleware`, `XPoweredByMiddleware`, and `ValidateInputPipe`.
