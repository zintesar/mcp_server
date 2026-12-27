# NEC MCP Server (Phase 1 Pilot)

Secure, read-only NestJS MCP server covering the NEC Digital wallet app (`NEC-07`), mobile app (`NEC-01`), and admin portal (`NEC-03`).

> [!NOTE]
> This is a Phase 1 pilot. There is no NEC live system or source code access yet; all data is clearly marked sample/recorded evidence.

## Stack
- Node 24, NestJS 12, TypeScript
- PostgreSQL with Sequelize (`sqlite3` for local tests only)
- Winston logging (`nest-winston`)
- Jest + Supertest

## Configuration
Copy `.env.example` to `.env` and populate all required values. Startup fails fast if required variables are missing (`src/config/env.validation.ts`).
TLS is terminated at the reverse proxy; the application does not load local SSL certificates or hardcoded passphrases.

## Scripts
```bash
npm ci
npm run build
npm run lint
npm test
npm run test:e2e
```
