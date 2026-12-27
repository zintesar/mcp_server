import { parseAllowedHosts, resolveListenHost } from './mcp.config';

describe('MCP Host & AllowedHosts Configuration', () => {
  it('respects HOST when set and defaults to 127.0.0.1', () => {
    expect(resolveListenHost('0.0.0.0')).toBe('0.0.0.0');
    expect(resolveListenHost('10.0.0.5')).toBe('10.0.0.5');
    expect(resolveListenHost('')).toBe('127.0.0.1');
    expect(resolveListenHost(undefined)).toBe('127.0.0.1');
  });

  it('parses MCP_ALLOWED_HOSTS and defaults to localhost addresses', () => {
    expect(parseAllowedHosts('mcp.internal, 127.0.0.1')).toEqual([
      'mcp.internal',
      '127.0.0.1',
    ]);
    expect(parseAllowedHosts(undefined)).toEqual([
      'localhost',
      '127.0.0.1',
      '[::1]',
    ]);
  });
});
