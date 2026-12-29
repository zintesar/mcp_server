import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UatAdminClient } from './uat-admin.client';
import {
  sanitizeGatewayLogRow,
  sanitizePayoutConnectorStatus,
  sanitizePayoutConnectorSummary,
  type SanitizedLogEntry,
  type SanitizedPartnerStatus,
  type SanitizedPartnerSummary,
} from './uat-admin.sanitizer';

interface AdminEnvelope<T> {
  issuccess?: boolean;
  statusCode?: number;
  payload?: T;
  message?: string;
}

interface GatewayLogsPayload {
  rows?: Record<string, unknown>[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

@Injectable()
export class UatAdminService {
  private readonly systemId: string;

  constructor(
    private readonly client: UatAdminClient,
    private readonly configService: ConfigService,
  ) {
    this.systemId =
      this.configService.get<string>('UAT_ADMIN_SYSTEM_ID') ?? 'NEC-03';
  }

  private isSystemAllowed(
    requestedSystemId: string | undefined,
    allowedSystems: string[],
  ): boolean {
    if (!allowedSystems.includes(this.systemId)) {
      return false;
    }
    if (requestedSystemId && requestedSystemId !== this.systemId) {
      return false;
    }
    return true;
  }

  private unwrapPayload<T>(raw: AdminEnvelope<T> | T): T | null {
    if (raw && typeof raw === 'object' && 'payload' in raw) {
      const env = raw as AdminEnvelope<T>;
      if (env.issuccess === false) {
        return null;
      }
      return env.payload ?? null;
    }
    return (raw as T) ?? null;
  }

  private encodeCursor(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64');
  }

  private decodeCursor(cursor?: string): number {
    if (!cursor) return 0;
    try {
      const parsed = JSON.parse(
        Buffer.from(cursor, 'base64').toString('utf8'),
      ) as { offset?: unknown };
      if (
        typeof parsed.offset === 'number' &&
        Number.isInteger(parsed.offset) &&
        parsed.offset >= 0
      ) {
        return parsed.offset;
      }
    } catch {
      return 0;
    }
    return 0;
  }

  getServiceHealth(
    input: { system_id?: string },
    allowedSystems: string[],
  ): {
    status: 'available' | 'not_available';
    system_id: string;
    source: string;
    recorded_at: string;
    message: 'not_available';
    reason: string;
  } {
    const recordedAt = new Date().toISOString();
    const targetSystem = input.system_id ?? this.systemId;
    const allowed = this.isSystemAllowed(input.system_id, allowedSystems);

    return {
      status: 'not_available',
      system_id: targetSystem,
      source: 'uat_admin_service',
      recorded_at: recordedAt,
      message: 'not_available',
      reason: allowed
        ? 'health_endpoint_not_implemented_on_admin_service'
        : 'system_not_in_agent_policy',
    };
  }

  async listPartners(
    input: {
      system_id?: string;
      protocol_type?: 'ALL' | 'REST' | 'SOAP' | 'FORM_POST' | 'SFTP';
      environment?: 'ALL' | 'SANDBOX' | 'PRODUCTION';
      status?: 'ALL' | 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'INACTIVE';
      cursor?: string;
      limit?: number;
    },
    allowedSystems: string[],
  ): Promise<{
    status: 'available' | 'not_available';
    system_id: string;
    items?: SanitizedPartnerSummary[];
    next_cursor?: string | null;
    has_more?: boolean;
    source: string;
    recorded_at: string;
    message?: 'not_available';
  }> {
    const recordedAt = new Date().toISOString();
    const source = 'uat_admin_service:/payout-connectors';

    if (
      !this.isSystemAllowed(input.system_id, allowedSystems) ||
      !this.client.isConfigured()
    ) {
      return {
        status: 'not_available',
        system_id: input.system_id ?? this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }

    try {
      const raw = await this.client.getJson<
        AdminEnvelope<Record<string, unknown>[]>
      >('/payout-connectors', {
        protocol_type: input.protocol_type,
        environment: input.environment,
        status: input.status,
      });

      const payload = this.unwrapPayload(raw);
      if (!Array.isArray(payload)) {
        return {
          status: 'not_available',
          system_id: this.systemId,
          source,
          recorded_at: recordedAt,
          message: 'not_available',
        };
      }

      const sanitized = payload
        .map((row) => sanitizePayoutConnectorSummary(row))
        .filter((item): item is SanitizedPartnerSummary => item !== null);

      const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
      const offset = this.decodeCursor(input.cursor);
      const pageItems = sanitized.slice(offset, offset + limit);
      const hasMore = offset + limit < sanitized.length;

      return {
        status: 'available',
        system_id: this.systemId,
        items: pageItems,
        next_cursor: hasMore ? this.encodeCursor(offset + limit) : null,
        has_more: hasMore,
        source,
        recorded_at: recordedAt,
      };
    } catch {
      return {
        status: 'not_available',
        system_id: this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }
  }

  async getPartnerStatus(
    input: { partner_id: number; system_id?: string },
    allowedSystems: string[],
  ): Promise<{
    status: 'available' | 'not_available';
    system_id: string;
    partner?: SanitizedPartnerStatus;
    source: string;
    recorded_at: string;
    message?: 'not_available';
  }> {
    const recordedAt = new Date().toISOString();
    const source = 'uat_admin_service:/payout-connectors/:id';

    if (
      !this.isSystemAllowed(input.system_id, allowedSystems) ||
      !this.client.isConfigured() ||
      !Number.isInteger(input.partner_id) ||
      input.partner_id <= 0
    ) {
      return {
        status: 'not_available',
        system_id: input.system_id ?? this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }

    try {
      const [detailRaw, cacheRaw] = await Promise.all([
        this.client.getJson<AdminEnvelope<Record<string, unknown>>>(
          `/payout-connectors/${input.partner_id}`,
        ),
        this.client
          .getJson<AdminEnvelope<Record<string, unknown>>>(
            `/payout-connectors/${input.partner_id}/cache-status`,
          )
          .catch(() => null),
      ]);

      const detailPayload = this.unwrapPayload(detailRaw);
      if (!detailPayload || typeof detailPayload !== 'object') {
        return {
          status: 'not_available',
          system_id: this.systemId,
          source,
          recorded_at: recordedAt,
          message: 'not_available',
        };
      }

      const cachePayload = cacheRaw ? this.unwrapPayload(cacheRaw) : null;
      const partner = sanitizePayoutConnectorStatus(
        detailPayload,
        cachePayload,
      );
      if (!partner) {
        return {
          status: 'not_available',
          system_id: this.systemId,
          source,
          recorded_at: recordedAt,
          message: 'not_available',
        };
      }

      return {
        status: 'available',
        system_id: this.systemId,
        partner,
        source,
        recorded_at: recordedAt,
      };
    } catch {
      return {
        status: 'not_available',
        system_id: this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }
  }

  async getSanitisedLogs(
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
    allowedSystems: string[],
  ): Promise<{
    status: 'available' | 'not_available';
    system_id: string;
    items?: SanitizedLogEntry[];
    page?: number;
    limit?: number;
    total?: number;
    total_pages?: number;
    source: string;
    recorded_at: string;
    message?: 'not_available';
  }> {
    const recordedAt = new Date().toISOString();
    const useBankingLogs = input.service_name === 'Roots';
    const path = useBankingLogs
      ? '/banking-providers/api-logs'
      : '/gateway-logs';
    const source = `uat_admin_service:${path}`;

    if (
      !this.isSystemAllowed(input.system_id, allowedSystems) ||
      !this.client.isConfigured()
    ) {
      return {
        status: 'not_available',
        system_id: input.system_id ?? this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }

    const page = Math.max(input.page ?? 1, 1);
    const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);

    try {
      const raw = await this.client.getJson<AdminEnvelope<GatewayLogsPayload>>(
        path,
        {
          page,
          limit,
          service_name: input.service_name,
          api_name: input.api_name,
          status: input.status,
          date_from: input.date_from,
          date_to: input.date_to,
        },
      );

      const payload = this.unwrapPayload(raw);
      if (!payload || !Array.isArray(payload.rows)) {
        return {
          status: 'not_available',
          system_id: this.systemId,
          source,
          recorded_at: recordedAt,
          message: 'not_available',
        };
      }

      const items = payload.rows
        .map((row) => sanitizeGatewayLogRow(row))
        .filter((row): row is SanitizedLogEntry => row !== null);

      return {
        status: 'available',
        system_id: this.systemId,
        items,
        page: typeof payload.page === 'number' ? payload.page : page,
        limit: typeof payload.limit === 'number' ? payload.limit : limit,
        total: typeof payload.total === 'number' ? payload.total : items.length,
        total_pages:
          typeof payload.totalPages === 'number' ? payload.totalPages : 1,
        source,
        recorded_at: recordedAt,
      };
    } catch {
      return {
        status: 'not_available',
        system_id: this.systemId,
        source,
        recorded_at: recordedAt,
        message: 'not_available',
      };
    }
  }
}
