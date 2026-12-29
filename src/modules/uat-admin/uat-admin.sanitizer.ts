export interface SanitizedPartnerSummary {
  id: number;
  connector_code: string;
  connector_name: string;
  provider_name: string;
  protocol_type: string;
  environment: string;
  status: string;
  active_version: number | null;
}

export interface SanitizedPartnerStatus extends SanitizedPartnerSummary {
  has_pending_approval: boolean;
  token_cache: {
    is_cached: boolean;
    ttl_seconds: number | null;
  };
}

export interface SanitizedLogEntry {
  id: number;
  created_at: string;
  service_name: string | null;
  api_name: string | null;
  status: string | null;
  retry: number | null;
}

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const BEARER_OR_JWT_PATTERN =
  /\b(?:Bearer\s+[A-Za-z0-9\-._~+/]+=*|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/gi;
const URL_PATTERN = /\bhttps?:\/\/[^\s"'<>]+/gi;

function cleanText(value: unknown): string {
  if (typeof value !== 'string') {
    return String(value ?? '');
  }
  return value
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(BEARER_OR_JWT_PATTERN, '[REDACTED_TOKEN]')
    .replace(URL_PATTERN, '[REDACTED_URL]');
}

function cleanNullableText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return cleanText(value);
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function sanitizePayoutConnectorSummary(
  raw: Record<string, unknown>,
): SanitizedPartnerSummary | null {
  const id = toFiniteNumberOrNull(raw.id);
  const connectorCode = cleanText(raw.connector_code ?? raw.code ?? '');
  if (id === null || !connectorCode) {
    return null;
  }

  return {
    id,
    connector_code: connectorCode,
    connector_name: cleanText(raw.connector_name ?? raw.name ?? ''),
    provider_name: cleanText(raw.provider_name ?? raw.provider ?? ''),
    protocol_type: cleanText(raw.protocol_type ?? raw.protocol ?? ''),
    environment: cleanText(raw.environment ?? ''),
    status: cleanText(raw.status ?? ''),
    active_version: toFiniteNumberOrNull(raw.active_version),
  };
}

export function sanitizePayoutConnectorStatus(
  raw: Record<string, unknown>,
  cacheRaw?: Record<string, unknown> | null,
): SanitizedPartnerStatus | null {
  const summary = sanitizePayoutConnectorSummary(raw);
  if (!summary) {
    return null;
  }

  const tokenObj =
    cacheRaw && typeof cacheRaw.token === 'object' && cacheRaw.token !== null
      ? (cacheRaw.token as Record<string, unknown>)
      : null;

  return {
    ...summary,
    has_pending_approval: Boolean(raw.has_pending_approval),
    token_cache: {
      is_cached: Boolean(tokenObj?.is_cached),
      ttl_seconds: toFiniteNumberOrNull(tokenObj?.ttl_seconds),
    },
  };
}

export function sanitizeGatewayLogRow(
  raw: Record<string, unknown>,
): SanitizedLogEntry | null {
  const id = toFiniteNumberOrNull(raw.id);
  if (id === null) {
    return null;
  }

  return {
    id,
    created_at: cleanText(raw.created_at ?? ''),
    service_name: cleanNullableText(raw.service_name),
    api_name: cleanNullableText(raw.api_name),
    status: cleanNullableText(raw.status),
    retry: toFiniteNumberOrNull(raw.retry),
  };
}
