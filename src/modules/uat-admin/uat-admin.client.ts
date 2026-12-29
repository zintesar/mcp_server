import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const UAT_ADMIN_FETCH = Symbol('UAT_ADMIN_FETCH');
export const UAT_ADMIN_ALLOWED_PATHS = Symbol('UAT_ADMIN_ALLOWED_PATHS');

export type UatFetchFn = typeof fetch;
export type AllowedPathPattern = string | RegExp;

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

interface TokenApiResponse {
  issuccess?: boolean;
  statusCode?: number;
  payload?: {
    status?: boolean;
    token_type?: string;
    access_token?: string;
    token?: string;
    expires_in_seconds?: number;
    expires_at?: string;
  };
  message?: string;
}

export class UatAdminError extends Error {
  constructor(
    public readonly code:
      | 'not_configured'
      | 'path_not_allowed'
      | 'auth_failed'
      | 'timeout'
      | 'response_too_large'
      | 'upstream_error'
      | 'invalid_json',
    message: string,
  ) {
    super(message);
    this.name = 'UatAdminError';
  }
}

const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

@Injectable()
export class UatAdminClient {
  private readonly baseUrl: string | null;
  private readonly tokenPath: string;
  private readonly username: string | null;
  private readonly password: string | null;
  private readonly validityDays: number;
  private readonly timeoutMs: number;
  private readonly maxResponseBytes: number;
  private readonly allowedExactPaths: Set<string>;
  private readonly allowedPathRegexes: RegExp[];
  private readonly fetchFn: UatFetchFn;

  private cachedToken: CachedToken | null = null;
  private inflightTokenPromise: Promise<string> | null = null;

  constructor(
    private readonly configService: ConfigService,
    @Optional() @Inject(UAT_ADMIN_FETCH) fetchFn?: UatFetchFn,
    @Optional()
    @Inject(UAT_ADMIN_ALLOWED_PATHS)
    allowedPaths: readonly AllowedPathPattern[] = [],
  ) {
    const rawBaseUrl = this.configService.get<string>('UAT_ADMIN_BASE_URL');
    this.baseUrl = rawBaseUrl ? rawBaseUrl.replace(/\/+$/, '') : null;

    const rawTokenPath =
      this.configService.get<string>('UAT_ADMIN_TOKEN_PATH') ??
      '/auth/mcp-token';
    this.tokenPath = rawTokenPath.startsWith('/')
      ? rawTokenPath
      : `/${rawTokenPath}`;

    this.username =
      this.configService.get<string>('UAT_ADMIN_USERNAME') ?? null;
    this.password =
      this.configService.get<string>('UAT_ADMIN_PASSWORD') ?? null;
    this.validityDays =
      this.configService.get<number>('UAT_ADMIN_TOKEN_VALIDITY_DAYS') ?? 90;
    this.timeoutMs =
      this.configService.get<number>('UAT_ADMIN_TIMEOUT_MS') ?? 5000;
    this.maxResponseBytes =
      this.configService.get<number>('UAT_ADMIN_MAX_RESPONSE_BYTES') ?? 1048576;

    const exactPaths: string[] = [];
    const regexes: RegExp[] = [];
    for (const pattern of allowedPaths) {
      if (typeof pattern === 'string') {
        exactPaths.push(this.normalizePath(pattern));
      } else {
        regexes.push(pattern);
      }
    }
    this.allowedExactPaths = new Set(exactPaths);
    this.allowedPathRegexes = regexes;
    this.fetchFn = fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  getAllowedPaths(): string[] {
    return [
      ...Array.from(this.allowedExactPaths.values()),
      ...this.allowedPathRegexes.map((r) => r.source),
    ];
  }

  private isPathAllowed(normalizedPath: string): boolean {
    if (this.allowedExactPaths.has(normalizedPath)) {
      return true;
    }
    return this.allowedPathRegexes.some((regex) => regex.test(normalizedPath));
  }

  /**
   * Executes a strict GET-only request against an explicitly allowlisted path.
   */
  async getJson<T = unknown>(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    if (!this.isConfigured() || !this.baseUrl) {
      throw new UatAdminError(
        'not_configured',
        'UAT Admin Service is not configured',
      );
    }

    const normalizedPath = this.normalizePath(path);
    if (!this.isPathAllowed(normalizedPath)) {
      throw new UatAdminError(
        'path_not_allowed',
        `Path is not in the UAT GET allowlist: ${normalizedPath}`,
      );
    }

    const url = this.buildUrl(normalizedPath, query);
    let token = await this.getAccessToken(false);
    let response = await this.executeGet(url, token);

    if (response.status === 401) {
      this.cachedToken = null;
      token = await this.getAccessToken(true);
      response = await this.executeGet(url, token);
    }

    if (!response.ok) {
      throw new UatAdminError(
        'upstream_error',
        `UAT Admin Service returned HTTP ${response.status}`,
      );
    }

    const rawBody = await this.readTextWithCap(response);
    try {
      return JSON.parse(rawBody) as T;
    } catch {
      throw new UatAdminError(
        'invalid_json',
        'UAT Admin Service returned invalid JSON',
      );
    }
  }

  private normalizePath(path: string): string {
    if (!path || path.includes('..') || path.includes('://')) {
      throw new UatAdminError('path_not_allowed', 'Invalid UAT request path');
    }
    const withoutQuery = path.split('?')[0];
    return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  }

  private buildUrl(
    normalizedPath: string,
    query?: Record<string, string | number | boolean | undefined>,
  ): string {
    const url = new URL(`${this.baseUrl}${normalizedPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private async getAccessToken(forceRefresh: boolean): Promise<string> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.cachedToken &&
      this.cachedToken.expiresAtMs - TOKEN_REFRESH_BUFFER_MS > now
    ) {
      return this.cachedToken.accessToken;
    }

    if (this.inflightTokenPromise) {
      return this.inflightTokenPromise;
    }

    this.inflightTokenPromise = this.fetchNewToken().finally(() => {
      this.inflightTokenPromise = null;
    });
    return this.inflightTokenPromise;
  }

  private async fetchNewToken(): Promise<string> {
    if (!this.baseUrl || !this.username || !this.password) {
      throw new UatAdminError(
        'not_configured',
        'UAT Admin Service credentials are not configured',
      );
    }

    const body = new URLSearchParams({
      username: this.username,
      password: this.password,
      validity_days: String(this.validityDays),
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(`${this.baseUrl}${this.tokenPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new UatAdminError(
          'auth_failed',
          `UAT token endpoint returned HTTP ${response.status}`,
        );
      }

      const raw = await this.readTextWithCap(response);
      const parsed = JSON.parse(raw) as TokenApiResponse;
      const accessToken =
        parsed.payload?.access_token ?? parsed.payload?.token ?? null;

      if (!parsed.issuccess || !accessToken) {
        throw new UatAdminError(
          'auth_failed',
          'UAT token endpoint response did not include an access token',
        );
      }

      const expiresAtMs = this.resolveExpiryMs(parsed.payload);
      this.cachedToken = { accessToken, expiresAtMs };
      return accessToken;
    } catch (err) {
      if (err instanceof UatAdminError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new UatAdminError('timeout', 'UAT token request timed out');
      }
      throw new UatAdminError('auth_failed', 'Failed to fetch UAT token');
    } finally {
      clearTimeout(timer);
    }
  }

  private resolveExpiryMs(payload: TokenApiResponse['payload']): number {
    if (payload?.expires_at) {
      const parsed = Date.parse(payload.expires_at);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    if (
      typeof payload?.expires_in_seconds === 'number' &&
      Number.isFinite(payload.expires_in_seconds) &&
      payload.expires_in_seconds > 0
    ) {
      return Date.now() + payload.expires_in_seconds * 1000;
    }
    return Date.now() + this.validityDays * 24 * 60 * 60 * 1000;
  }

  private async executeGet(url: string, token: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchFn(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new UatAdminError('timeout', 'UAT GET request timed out');
      }
      throw new UatAdminError('upstream_error', 'UAT GET request failed');
    } finally {
      clearTimeout(timer);
    }
  }

  private async readTextWithCap(response: Response): Promise<string> {
    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > this.maxResponseBytes) {
      throw new UatAdminError(
        'response_too_large',
        `UAT response exceeded ${this.maxResponseBytes} bytes`,
      );
    }

    if (!response.body) {
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > this.maxResponseBytes) {
        throw new UatAdminError(
          'response_too_large',
          `UAT response exceeded ${this.maxResponseBytes} bytes`,
        );
      }
      return text;
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > this.maxResponseBytes) {
          await reader.cancel();
          throw new UatAdminError(
            'response_too_large',
            `UAT response exceeded ${this.maxResponseBytes} bytes`,
          );
        }
        chunks.push(value);
      }
    }

    return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  }
}
