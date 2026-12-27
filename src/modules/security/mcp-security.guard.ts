import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { AuditService } from '../audit/audit.service';
import { PolicyService } from './policy.service';
import { RateLimiterService } from './rate-limiter.service';
import { MCP_AUDITED_SYMBOL, type McpRequestWithAudit } from './security.types';

@Injectable()
export class McpSecurityGuard implements CanActivate {
  constructor(
    private readonly policyService: PolicyService,
    private readonly rateLimiterService: RateLimiterService,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const mcpExecutionContext = McpExecutionContext.create(context);
    const mcpCtx = mcpExecutionContext.getContext();
    const args = mcpExecutionContext.getArgByIndex<Record<string, unknown>>(0);

    const agentId = mcpCtx.authInfo?.clientId || 'anonymous';
    const toolName = mcpCtx.name;
    const systemId =
      typeof args?.system_id === 'string' ? args.system_id : null;
    const req = mcpCtx.request as McpRequestWithAudit | undefined;

    const markAudited = () => {
      if (req) {
        req[MCP_AUDITED_SYMBOL] = true;
      }
    };

    const rateResult = this.rateLimiterService.checkAndConsume(agentId);
    if (!rateResult.allowed) {
      markAudited();
      try {
        await this.auditService.record({
          agentId,
          toolName,
          systemId,
          decision: 'deny',
          reason: 'rate_limit_exceeded',
        });
      } catch {
        // Still deny even if audit fails
      }
      throw new HttpException(
        'Rate limit exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let decision: { allowed: boolean; reason: string };
    try {
      decision = await this.policyService.authorizeToolCall(
        agentId,
        mcpCtx.authInfo?.scopes ?? [],
        toolName,
        systemId ?? undefined,
      );
    } catch {
      markAudited();
      try {
        await this.auditService.record({
          agentId,
          toolName,
          systemId,
          decision: 'deny',
          reason: 'policy_evaluation_failed',
        });
      } catch {
        // Still deny
      }
      throw new InternalServerErrorException('Authorization check failed');
    }

    if (!decision.allowed) {
      markAudited();
      try {
        await this.auditService.record({
          agentId,
          toolName,
          systemId,
          decision: 'deny',
          reason: decision.reason,
        });
      } catch {
        // Still deny
      }
      throw new ForbiddenException(decision.reason);
    }

    // Fail-closed: if audit persistence fails, return no data.
    markAudited();
    try {
      await this.auditService.record({
        agentId,
        toolName,
        systemId,
        decision: 'allow',
        reason: decision.reason,
      });
    } catch {
      throw new InternalServerErrorException(
        'Audit logging failed; refusing to return data',
      );
    }

    return true;
  }
}
