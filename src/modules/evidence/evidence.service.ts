import { Inject, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { DATABASE_CONNECTION } from '../../config/constants';
import { EvidenceDefectModel } from '../../models/evidence-defect.model';
import { EvidenceTestRunModel } from '../../models/evidence-test-run.model';
import { EvidenceUatCaseModel } from '../../models/evidence-uat-case.model';

const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;

export type EvidenceNotAvailableResult = {
  status: 'not_available';
  message: 'not_available';
};

export interface PaginatedEvidenceResult<T> {
  status: 'available';
  items: T[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface OpenDefectItem {
  id: string;
  system_id: string;
  severity: string;
  title: string;
  status: string;
  description: string | null;
  source: string;
  recorded_at: string;
}

export interface UatCaseItem {
  id: string;
  system_id: string;
  case_key: string;
  title: string;
  status: string;
  evidence_ref: string;
  source: string;
  recorded_at: string;
}

export interface TestRunItem {
  id: string;
  system_id: string;
  suite_name: string;
  status: string;
  passed_count: number;
  failed_count: number;
  skipped_count: number;
  evidence_ref: string | null;
  source: string;
  recorded_at: string;
}

@Injectable()
export class EvidenceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly sequelize: Sequelize,
  ) {}

  private normalizeLimit(limit?: number): number {
    if (!limit || !Number.isFinite(limit) || limit < 1) {
      return DEFAULT_PAGE_LIMIT;
    }
    return Math.min(Math.floor(limit), MAX_PAGE_LIMIT);
  }

  private parseCursor(cursor?: string): number | null {
    if (!cursor) {
      return null;
    }
    const parsed = Number(cursor);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return null;
    }
    return parsed;
  }

  private buildPagination<T extends { id: string }>(
    mapped: T[],
    limit: number,
  ): PaginatedEvidenceResult<T> {
    const hasMore = mapped.length > limit;
    const items = hasMore ? mapped.slice(0, limit) : mapped;
    const nextCursor = hasMore ? items[items.length - 1].id : null;
    return {
      status: 'available',
      items,
      next_cursor: nextCursor,
      has_more: hasMore,
    };
  }

  async listOpenDefects(
    params: {
      system_id?: string;
      severity?: string;
      cursor?: string;
      limit?: number;
    },
    allowedSystems: readonly string[],
  ): Promise<
    PaginatedEvidenceResult<OpenDefectItem> | EvidenceNotAvailableResult
  > {
    if (allowedSystems.length === 0) {
      return { status: 'not_available', message: 'not_available' };
    }
    if (params.system_id && !allowedSystems.includes(params.system_id)) {
      return { status: 'not_available', message: 'not_available' };
    }

    const limit = this.normalizeLimit(params.limit);
    const cursorId = this.parseCursor(params.cursor);

    const where: Record<string, unknown> = {
      status: { [Op.notIn]: ['resolved', 'closed'] },
      system_id: params.system_id
        ? params.system_id
        : { [Op.in]: [...allowedSystems] },
    };
    if (params.severity) {
      where.severity = params.severity;
    }
    if (cursorId !== null) {
      where.id = { [Op.gt]: cursorId };
    }

    const rows = await EvidenceDefectModel.findAll({
      where,
      order: [['id', 'ASC']],
      limit: limit + 1,
    });

    if (rows.length === 0) {
      return { status: 'not_available', message: 'not_available' };
    }

    const mapped: OpenDefectItem[] = rows.map((row) => ({
      id: String(row.id),
      system_id: row.system_id,
      severity: row.severity,
      title: row.title,
      status: row.status,
      description: row.description ?? null,
      source: row.source,
      recorded_at: new Date(row.recorded_at).toISOString(),
    }));

    return this.buildPagination(mapped, limit);
  }

  async getUatStatus(
    params: {
      system_id: string;
      cursor?: string;
      limit?: number;
    },
    allowedSystems: readonly string[],
  ): Promise<
    PaginatedEvidenceResult<UatCaseItem> | EvidenceNotAvailableResult
  > {
    if (!allowedSystems.includes(params.system_id)) {
      return { status: 'not_available', message: 'not_available' };
    }

    const limit = this.normalizeLimit(params.limit);
    const cursorId = this.parseCursor(params.cursor);

    const where: Record<string, unknown> = {
      system_id: params.system_id,
    };
    if (cursorId !== null) {
      where.id = { [Op.gt]: cursorId };
    }

    const rows = await EvidenceUatCaseModel.findAll({
      where,
      order: [['id', 'ASC']],
      limit: limit + 1,
    });

    if (rows.length === 0) {
      return { status: 'not_available', message: 'not_available' };
    }

    const mapped: UatCaseItem[] = rows.map((row) => ({
      id: String(row.id),
      system_id: row.system_id,
      case_key: row.case_key,
      title: row.title,
      status: row.status,
      evidence_ref: row.evidence_ref,
      source: row.source,
      recorded_at: new Date(row.recorded_at).toISOString(),
    }));

    return this.buildPagination(mapped, limit);
  }

  async getTestResults(
    params: {
      system_id: string;
      cursor?: string;
      limit?: number;
    },
    allowedSystems: readonly string[],
  ): Promise<
    PaginatedEvidenceResult<TestRunItem> | EvidenceNotAvailableResult
  > {
    if (!allowedSystems.includes(params.system_id)) {
      return { status: 'not_available', message: 'not_available' };
    }

    const limit = this.normalizeLimit(params.limit);
    const cursorId = this.parseCursor(params.cursor);

    const where: Record<string, unknown> = {
      system_id: params.system_id,
    };
    if (cursorId !== null) {
      where.id = { [Op.gt]: cursorId };
    }

    const rows = await EvidenceTestRunModel.findAll({
      where,
      order: [['id', 'ASC']],
      limit: limit + 1,
    });

    if (rows.length === 0) {
      return { status: 'not_available', message: 'not_available' };
    }

    const mapped: TestRunItem[] = rows.map((row) => ({
      id: String(row.id),
      system_id: row.system_id,
      suite_name: row.suite_name,
      status: row.status,
      passed_count: row.passed_count,
      failed_count: row.failed_count,
      skipped_count: row.skipped_count,
      evidence_ref: row.evidence_ref ?? null,
      source: row.source,
      recorded_at: new Date(row.recorded_at).toISOString(),
    }));

    return this.buildPagination(mapped, limit);
  }
}
