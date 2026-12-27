import { Global, Module } from '@nestjs/common';
import { AuthVerifierService } from './auth-verifier.service';
import { PolicyService } from './policy.service';
import { RateLimiterService } from './rate-limiter.service';
import { McpSecurityGuard } from './mcp-security.guard';
import { McpAuditMiddleware } from './mcp-audit.middleware';

@Global()
@Module({
  providers: [
    AuthVerifierService,
    PolicyService,
    RateLimiterService,
    McpSecurityGuard,
    McpAuditMiddleware,
  ],
  exports: [
    AuthVerifierService,
    PolicyService,
    RateLimiterService,
    McpSecurityGuard,
    McpAuditMiddleware,
  ],
})
export class SecurityModule {}
