import { Injectable, UseGuards } from '@nestjs/common';
import { Tool, type McpContext } from '@nestjs/mcp';
import * as z from 'zod';
import { McpSecurityGuard } from '../security/mcp-security.guard';
import { PolicyService } from '../security/policy.service';
import { EvidenceService } from './evidence.service';

const systemIdInput = z
  .string()
  .regex(/^NEC-(?:0[1-9]|1[0-5])$/)
  .describe('NEC system identifier (e.g. NEC-01, NEC-03, NEC-07)');

const paginationFields = {
  cursor: z
    .string()
    .optional()
    .describe('Opaque pagination cursor from previous response'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Page size (default 20, max 100)'),
};

const defectItemSchema = z.object({
  id: z.string(),
  system_id: z.string(),
  severity: z.string(),
  title: z.string(),
  status: z.string(),
  description: z.string().nullable(),
  source: z.string(),
  recorded_at: z.string(),
});

const uatItemSchema = z.object({
  id: z.string(),
  system_id: z.string(),
  case_key: z.string(),
  title: z.string(),
  status: z.string(),
  evidence_ref: z.string(),
  source: z.string(),
  recorded_at: z.string(),
});

const testRunItemSchema = z.object({
  id: z.string(),
  system_id: z.string(),
  suite_name: z.string(),
  status: z.string(),
  passed_count: z.number(),
  failed_count: z.number(),
  skipped_count: z.number(),
  evidence_ref: z.string().nullable(),
  source: z.string(),
  recorded_at: z.string(),
});

function paginatedOutputSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    status: z.enum(['available', 'not_available']),
    items: z.array(itemSchema).optional(),
    next_cursor: z.string().nullable().optional(),
    has_more: z.boolean().optional(),
    message: z.literal('not_available').optional(),
  });
}

@UseGuards(McpSecurityGuard)
@Injectable()
export class EvidenceToolsService {
  constructor(
    private readonly evidenceService: EvidenceService,
    private readonly policyService: PolicyService,
  ) {}

  private getAllowedSystems(ctx: McpContext): string[] {
    const agentId = ctx.authInfo?.clientId || 'anonymous';
    return this.policyService.getAllowedSystems(agentId);
  }

  @Tool({
    name: 'list_open_defects',
    title: 'List Open Defects',
    description:
      'List unresolved defects recorded from portal and app testing. Read-only and paginated; returns not_available when no matching evidence exists.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput.optional(),
      severity: z
        .enum(['critical', 'high', 'medium', 'low'])
        .optional()
        .describe('Optional severity filter'),
      ...paginationFields,
    }),
    outputSchema: paginatedOutputSchema(defectItemSchema),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  listOpenDefects(
    input: {
      system_id?: string;
      severity?: 'critical' | 'high' | 'medium' | 'low';
      cursor?: string;
      limit?: number;
    },
    ctx: McpContext,
  ) {
    return this.evidenceService.listOpenDefects(
      input,
      this.getAllowedSystems(ctx),
    );
  }

  @Tool({
    name: 'get_uat_status',
    title: 'Get UAT Status',
    description:
      'Get UAT cases, status, and evidence references for a NEC system. Read-only and paginated; returns not_available when missing.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput,
      ...paginationFields,
    }),
    outputSchema: paginatedOutputSchema(uatItemSchema),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  getUatStatus(
    input: { system_id: string; cursor?: string; limit?: number },
    ctx: McpContext,
  ) {
    return this.evidenceService.getUatStatus(
      input,
      this.getAllowedSystems(ctx),
    );
  }

  @Tool({
    name: 'get_test_results',
    title: 'Get Test Results',
    description:
      'Get recorded test runs for a NEC system. Read-only and paginated; returns not_available when missing.',
    scopes: ['mcp:read'],
    inputSchema: z.object({
      system_id: systemIdInput,
      ...paginationFields,
    }),
    outputSchema: paginatedOutputSchema(testRunItemSchema),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  getTestResults(
    input: {
      system_id: string;
      cursor?: string;
      limit?: number;
    },
    ctx: McpContext,
  ) {
    return this.evidenceService.getTestResults(
      input,
      this.getAllowedSystems(ctx),
    );
  }
}
