import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './config/database/database.module';
import { validateEnv } from './config/env.validation';
import { AuditModule } from './modules/audit/audit.module';
import { EvidenceModule } from './modules/evidence/evidence.module';
import { NecMcpModule } from './modules/mcp/mcp.module';
import { McpAuditMiddleware } from './modules/security/mcp-audit.middleware';
import { SecurityModule } from './modules/security/security.module';
import { UatAdminModule } from './modules/uat-admin/uat-admin.module';
import {
  LoggerMiddleware,
  NoSniffMiddleware,
  XPoweredByMiddleware,
} from './middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
    DatabaseModule,
    AuditModule,
    SecurityModule,
    NecMcpModule,
    EvidenceModule,
    UatAdminModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(LoggerMiddleware, NoSniffMiddleware, XPoweredByMiddleware)
      .forRoutes('*');

    consumer.apply(McpAuditMiddleware).forRoutes('mcp');
  }
}
