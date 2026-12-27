const DEFAULT_ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;

export function resolveListenHost(envHost?: string): string {
  const trimmed = envHost?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : '127.0.0.1';
}

export function parseAllowedHosts(raw?: string): string[] {
  if (!raw) {
    return [...DEFAULT_ALLOWED_HOSTS];
  }
  const hosts = raw
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  return hosts.length > 0 ? hosts : [...DEFAULT_ALLOWED_HOSTS];
}
