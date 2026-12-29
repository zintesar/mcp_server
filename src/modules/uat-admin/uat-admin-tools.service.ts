import { Injectable, UseGuards } from '@nestjs/common';
import { Tool, type McpContext } from '@nestjs/mcp';
import * as z from 'zod';
import { McpSecurityGuard } from '../security/mcp-security.guard';
import { PolicyService } from '../security/policy.service';
import { UatAdminService } from './uat-admin.service';

const systemIdInput = z
  .string()
  .regex(/^NEC-(?:0[1-9]|1[0-5])$/)
  .describe('NEC system identifier (e.g. NEC-03)');

const partnerSummarySchema = z.object({
  id: z.number(),
  connector_code: z.string(),
  connector_name: z.string(),
  provider_name: z.string(),
  protocol_type: z.string(),
  environment: z.string(),
  status: z.string(),
  active_version: z.number().nullable(),
});

const partnerStatusSchema = partnerSummarySchema.extend({
  has_pending_approval: z.boolean(),
  token_cache: z.object({
    is_cached: z.boolean(),
    ttl_seconds: z.number().nullable(),
  }),
});

const logEntrySchema = z.object({
  id: z.number(),
  created_at: z.string(),
  service_name: z.string().nullable(),
  api_name: z.string().nullable(),
  status: z.string().nullable(),
  retry: z.number().nullable(),
});

@UseGuards(McpSecurityGuard)
@Injectable()
export class UatAdminToolsService {
  constructor(
    private readonly uatAdminService: UatAdminService,
    private readonly policyService: PolicyService,
  ) {}

  private getAllowedSystems(ctx: McpContext): string[] {
    const agentId = ctx.authInfo?.clientId || 'anonymous';
    return this.policyService.getAllowedSystems(agentId);
  }

  @Tool({
    name: 'get_service_health',
    title: 'Get Service Health',
    description:
      'Retrieve UAT Admin Service health status. Read-only; returns not_available when no health endpoint is implemented upstream.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput.optional(),
    }),
    outputSchema: z.object({
      status: z.enum(['available', 'not_available']),
      system_id: z.string(),
      source: z.string(),
      recorded_at: z.string(),
      message: z.literal('not_available'),
      reason: z.string(),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  getServiceHealth(input: { system_id?: string }, ctx: McpContext) {
    return this.uatAdminService.getServiceHealth(
      input,
      this.getAllowedSystems(ctx),
    );
  }

  @Tool({
    name: 'list_partners',
    title: 'List Partners',
    description:
      'List connected payout partners from the UAT Admin Service. Read-only, sanitized, and paginated.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput.optional(),
      protocol_type: z
        .enum(['ALL', 'REST', 'SOAP', 'FORM_POST', 'SFTP'])
        .optional(),
      environment: z.enum(['ALL', 'SANDBOX', 'PRODUCTION']).optional(),
      status: z
        .enum(['ALL', 'DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'INACTIVE'])
        .optional(),
      cursor: z.string().optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    outputSchema: z.object({
      status: z.enum(['available', 'not_available']),
      system_id: z.string(),
      items: z.array(partnerSummarySchema).optional(),
      next_cursor: z.string().nullable().optional(),
      has_more: z.boolean().optional(),
      source: z.string(),
      recorded_at: z.string(),
      message: z.literal('not_available').optional(),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  listPartners(
    input: {
      system_id?: string;
      protocol_type?: 'ALL' | 'REST' | 'SOAP' | 'FORM_POST' | 'SFTP';
      environment?: 'ALL' | 'SANDBOX' | 'PRODUCTION';
      status?: 'ALL' | 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'INACTIVE';
      cursor?: string;
      limit?: number;
    },
    ctx: McpContext,
  ) {
    return this.uatAdminService.listPartners(
      input,
      this.getAllowedSystems(ctx),
    );
  }

  @Tool({
    name: 'get_partner_status',
    title: 'Get Partner Status',
    description:
      'Retrieve sanitized integration status and token cache state for a specific payout partner.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      partner_id: z
        .number()
        .int()
        .positive()
        .describe('Numeric payout connector ID'),
      system_id: systemIdInput.optional(),
    }),
    outputSchema: z.object({
      status: z.enum(['available', 'not_available']),
      system_id: z.string(),
      partner: partnerStatusSchema.optional(),
      source: z.string(),
      recorded_at: z.string(),
      message: z.literal('not_available').optional(),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  getPartnerStatus(
    input: { partner_id: number; system_id?: string },
    ctx: McpContext,
  ) {
    return this.uatAdminService.getPartnerStatus(
      input,
      this.getAllowedSystems(ctx),
    );
  }

  @Tool({
    name: 'get_sanitised_logs',
    title: 'Get Sanitised Logs',
    description:
      'Inspect sanitized operational gateway logs (or Roots banking provider logs) with URLs, reference IDs, and bodies stripped.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput.optional(),
      service_name: z.string().max(100).optional(),
      api_name: z.string().max(100).optional(),
      status: z.string().max(32).optional(),
      date_from: z.string().max(32).optional(),
      date_to: z.string().max(32).optional(),
      page: z.number().int().min(1).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    outputSchema: z.object({
      status: z.enum(['available', 'not_available']),
      system_id: z.string(),
      items: z.array(logEntrySchema).optional(),
      page: z.number().optional(),
      limit: z.number().optional(),
      total: z.number().optional(),
      total_pages: z.number().optional(),
      source: z.string(),
      recorded_at: z.string(),
      message: z.literal('not_available').optional(),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  getSanitisedLogs(
    input: {
      system_id?: string;
      service_name?: string;
      api_name?: string;
      status?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      limit?: number;
    },
    ctx: McpContext,
  ) {
    return this.uatAdminService.getSanitisedLogs(
      input,
      this.getAllowedSystems(ctx),
    );
  }
}
