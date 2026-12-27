import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

@Injectable()
export class RateLimiterService {
  private readonly buckets = new Map<string, RateBucket>();

  constructor(private readonly configService: ConfigService) {}

  checkAndConsume(agentId: string): RateLimitResult {
    const maxRequests = Math.max(
      1,
      Number(this.configService.get<string>('MCP_RATE_LIMIT_MAX') || 60),
    );
    const windowMs = Math.max(
      1000,
      Number(
        this.configService.get<string>('MCP_RATE_LIMIT_WINDOW_MS') || 60000,
      ),
    );

    const now = Date.now();
    const existing = this.buckets.get(agentId);

    if (!existing || now >= existing.resetAt) {
      const resetAt = now + windowMs;
      this.buckets.set(agentId, { count: 1, resetAt });
      return { allowed: true, remaining: maxRequests - 1, resetAt };
    }

    if (existing.count >= maxRequests) {
      return { allowed: false, remaining: 0, resetAt: existing.resetAt };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: maxRequests - existing.count,
      resetAt: existing.resetAt,
    };
  }

  reset(agentId?: string): void {
    if (agentId) {
      this.buckets.delete(agentId);
    } else {
      this.buckets.clear();
    }
  }
}
