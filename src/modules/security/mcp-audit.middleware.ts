import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { decodeJwt } from 'jose';
import { AuditService } from '../audit/audit.service';
import { MCP_AUDITED_SYMBOL, type McpRequestWithAudit } from './security.types';

@Injectable()
export class McpAuditMiddleware implements NestMiddleware {
  constructor(private readonly auditService: AuditService) {}

  use(req: McpRequestWithAudit, res: Response, next: NextFunction): void {
    const originalEnd = res.end.bind(res);
    let handled = false;

    res.end = ((...args: Parameters<Response['end']>) => {
      if (handled || req[MCP_AUDITED_SYMBOL]) {
        return originalEnd(...args);
      }
      handled = true;

      const isAllowed = res.statusCode < 400;
      const { toolName, systemId } = this.extractRpcTarget(req.body);
      const agentId = this.extractBestEffortAgentId(req.headers.authorization);
      const reason = this.resolveReason(res.statusCode);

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
          // Fail-closed: if audit fails on an otherwise allowed request, return no data.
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

  private extractRpcTarget(body: unknown): {
    toolName: string | null;
    systemId: string | null;
  } {
    if (typeof body !== 'object' || body === null) {
      return { toolName: null, systemId: null };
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
      return { toolName, systemId };
    }

    return { toolName: method, systemId: null };
  }

  private extractBestEffortAgentId(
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
    try {
      const claims = decodeJwt(token);
      const candidates = [claims.azp, claims['client_id'], claims.sub];
      for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim().length > 0) {
          return candidate.trim();
        }
      }
    } catch {
      // Malformed JWT
    }
    return 'anonymous';
  }

  private resolveReason(statusCode: number): string {
    if (statusCode === 401) {
      return 'authentication_failed';
    }
    if (statusCode === 403) {
      return 'forbidden_or_insufficient_scope';
    }
    if (statusCode === 429) {
      return 'rate_limit_exceeded';
    }
    if (statusCode < 400) {
      return 'authorized';
    }
    return `http_error_${statusCode}`;
  }
}
