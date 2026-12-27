import { Injectable, UseGuards } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';
import { McpSecurityGuard } from '../security/mcp-security.guard';
import { NEC_SYSTEMS_REGISTRY, type NecSystemEntry } from './systems.registry';

const systemEntrySchema = z.object({
  system_id: z.string(),
  name: z.string(),
  status: z.enum(['hosted access only', 'not yet assessed']),
  sample_data: z.literal(true),
});

const listSystemsOutputSchema = z.object({
  systems: z.array(systemEntrySchema),
  sample_data: z.literal(true),
  note: z.string(),
});

export interface ListSystemsResult {
  systems: NecSystemEntry[];
  sample_data: true;
  note: string;
}

@UseGuards(McpSecurityGuard)
@Injectable()
export class McpToolsService {
  /**
   * Read-only tool returning the Phase 1 pilot system registry (NEC-01..NEC-15).
   */
  @Tool({
    name: 'list_systems',
    title: 'List NEC Systems',
    description:
      'List NEC systems (NEC-01 through NEC-15) and their Phase 1 pilot access/assessment status. Read-only sample registry.',
    scopes: ['mcp:read'],
    inputSchema: z.object({}),
    outputSchema: listSystemsOutputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  })
  listSystems(): ListSystemsResult {
    return {
      systems: [...NEC_SYSTEMS_REGISTRY],
      sample_data: true,
      note: 'Phase 1 pilot sample registry. NEC-01, NEC-03, and NEC-07 are hosted access only; all other NEC-01..NEC-15 entries are not yet assessed.',
    };
  }
}
