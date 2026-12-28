import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuthVerifierService } from './auth-verifier.service';
import { PolicyService } from './policy.service';
import { MCP_AUDITED_SYMBOL, type McpRequestWithAudit } from './security.types';

const KNOWN_MCP_METHODS = new Set([
  'initialize',
  'notifications/initialized',
  'server/discover',
  'tools/list',
  'tools/call',
  'ping',
]);

@Injectable()
export class McpAuditMiddleware implements NestMiddleware {
  constructor(
    private readonly auditService: AuditService,
    private readonly authVerifierService: AuthVerifierService,
    private readonly policyService: PolicyService,
  ) {}

  use(req: McpRequestWithAudit, res: Response, next: NextFunction): void {
    void this.handleRequest(req, res, next);
  }

  private async handleRequest(
    req: McpRequestWithAudit,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    let killSwitchBlocked = false;
    let killSwitchReason = 'global_kill_switch_active';

    try {
      killSwitchBlocked = await this.policyService.isKillSwitchActive();
    } catch {
      killSwitchBlocked = true;
      killSwitchReason = 'kill_switch_check_failed';
    }

    if (killSwitchBlocked) {
      req[MCP_AUDITED_SYMBOL] = true;
      const { toolName, systemId } = this.extractRpcTarget(req.body);
      const agentId = this.resolveVerifiedOrAnonymousAgentId(
        req.headers.authorization,
      );
      try {
        await this.auditService.record({
          agentId,
          toolName,
          systemId,
          decision: 'deny',
          reason: killSwitchReason,
        });
      } catch {
        // Still deny even if audit fails
      }
      res.status(403).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Access blocked by emergency disconnect',
        },
        id: null,
      });
      return;
    }

    const originalEnd = res.end.bind(res);
    let handled = false;

    res.end = ((...args: Parameters<Response['end']>) => {
      if (handled || req[MCP_AUDITED_SYMBOL]) {
        return originalEnd(...args);
      }
      handled = true;

      const { method, toolName, systemId } = this.extractRpcTarget(req.body);
      const agentId = this.resolveVerifiedOrAnonymousAgentId(
        req.headers.authorization,
      );
      const bodyText = this.extractBodyText(args[0]);
      const hasRpcError = this.responseHasRpcError(bodyText);
      const isKnownMethod = method !== null && KNOWN_MCP_METHODS.has(method);
      const isToolCallBypassedGuard = method === 'tools/call';

      const isAllowed =
        res.statusCode < 400 &&
        !hasRpcError &&
        isKnownMethod &&
        !isToolCallBypassedGuard;

      const reason = this.resolveReason(
        res.statusCode,
        hasRpcError,
        isKnownMethod,
        isToolCallBypassedGuard,
      );

      void this.auditService
        .record({
          agentId,
          toolName,
          systemId,
          decision: isAllowed ? 'allow' : 'deny',
          reason,
        })
        .then(() => {
          originalEnd(...args);
        })
        .catch(() => {
          if (isAllowed && !res.headersSent) {
            res.statusCode = 500;
            res.setHeader('content-type', 'application/json');
            originalEnd(
              JSON.stringify({
                jsonrpc: '2.0',
                error: {
                  code: -32603,
                  message: 'Audit logging failed; no data returned',
                },
                id: null,
              }),
            );
            return;
          }
          originalEnd(...args);
        });

      return res;
    }) as Response['end'];

    next();
  }

  private extractBodyText(chunk: unknown): string {
    if (typeof chunk === 'string') {
      return chunk;
    }
    if (Buffer.isBuffer(chunk)) {
      return chunk.toString('utf8');
    }
    return '';
  }

  private responseHasRpcError(bodyText: string): boolean {
    if (!bodyText) {
      return false;
    }
    const trimmed = bodyText.trim();
    const candidates = trimmed.startsWith('data:')
      ? trimmed
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice('data:'.length).trim())
      : [trimmed];

    for (const candidate of candidates) {
      if (!candidate.startsWith('{')) {
        continue;
      }
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        if (parsed.error !== undefined) {
          return true;
        }
        const result = parsed.result as Record<string, unknown> | undefined;
        if (result && result.isError === true) {
          return true;
        }
      } catch {
        // Non-JSON payload
      }
    }
    return false;
  }

  private extractRpcTarget(body: unknown): {
    method: string | null;
    toolName: string | null;
    systemId: string | null;
  } {
    if (typeof body !== 'object' || body === null) {
      return { method: null, toolName: null, systemId: null };
    }
    const rpc = body as Record<string, unknown>;
    const method = typeof rpc.method === 'string' ? rpc.method : null;
    const params =
      typeof rpc.params === 'object' && rpc.params !== null
        ? (rpc.params as Record<string, unknown>)
        : null;

    if (method === 'tools/call' && params) {
      const toolName = typeof params.name === 'string' ? params.name : method;
      const toolArgs =
        typeof params.arguments === 'object' && params.arguments !== null
          ? (params.arguments as Record<string, unknown>)
          : null;
      const systemId =
        toolArgs && typeof toolArgs.system_id === 'string'
          ? toolArgs.system_id
          : null;
      return { method, toolName, systemId };
    }

    return { method, toolName: method, systemId: null };
  }

  private resolveVerifiedOrAnonymousAgentId(
    authHeader: string | string[] | undefined,
  ): string {
    const header = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (!header || !header.startsWith('Bearer ')) {
      return 'anonymous';
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return 'anonymous';
    }
    return this.authVerifierService.getVerifiedAgentId(token) ?? 'unverified';
  }

  private resolveReason(
    statusCode: number,
    hasRpcError: boolean,
    isKnownMethod: boolean,
    isToolCallBypassedGuard: boolean,
  ): string {
    if (statusCode === 401) {
      return 'authentication_failed';
    }
    if (statusCode === 403) {
      return 'forbidden_or_insufficient_scope';
    }
    if (statusCode === 429) {
      return 'rate_limit_exceeded';
    }
    if (statusCode >= 400) {
      return `http_error_${statusCode}`;
    }
    if (isToolCallBypassedGuard) {
      return 'tool_call_rejected';
    }
    if (hasRpcError) {
      return 'jsonrpc_error';
    }
    if (!isKnownMethod) {
      return 'unknown_mcp_method';
    }
    return 'authorized';
  }
}
