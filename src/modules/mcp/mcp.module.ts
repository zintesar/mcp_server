import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { McpModule } from '@nestjs/mcp';
import { AuthVerifierService } from '../security/auth-verifier.service';
import { SecurityModule } from '../security/security.module';
import { parseAllowedHosts } from './mcp.config';
import { McpToolsService } from './mcp-tools.service';

@Module({
  imports: [
    SecurityModule,
    McpModule.forRootAsync({
      imports: [SecurityModule],
      inject: [ConfigService, AuthVerifierService],
      useFactory: (
        configService: ConfigService,
        authVerifier: AuthVerifierService,
      ) => ({
        name: 'nec-mcp-server',
        version: '0.1.0',
        title: 'NEC MCP Server (Phase 1 Pilot)',
        description:
          'Read-only Model Context Protocol server for the NEC Digital wallet, mobile app, and admin portal pilot.',
        http: {
          legacy: 'stateless',
          responseMode: 'auto',
          allowedHosts: parseAllowedHosts(
            configService.get<string>('MCP_ALLOWED_HOSTS'),
          ),
        },
        auth: {
          verifier: authVerifier,
          resource: configService.getOrThrow<string>('MCP_RESOURCE_URI'),
          authorizationServers: [
            configService.getOrThrow<string>('OIDC_ISSUER'),
          ],
          scopesSupported: ['mcp:read'],
        },
      }),
    }),
  ],
  providers: [McpToolsService],
})
export class NecMcpModule {}
