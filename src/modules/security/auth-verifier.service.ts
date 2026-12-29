import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { McpTokenVerifier } from '@nestjs/mcp';
import type { AuthInfo } from '@modelcontextprotocol/server';
import {
  createRemoteJWKSet,
  importSPKI,
  jwtVerify,
  type JWTPayload,
} from 'jose';

const DEFAULT_MAX_TOKEN_TTL_SECONDS = 900; // 15 minutes

type KeyResolver =
  | ReturnType<typeof createRemoteJWKSet>
  | Awaited<ReturnType<typeof importSPKI>>;

@Injectable()
export class AuthVerifierService implements McpTokenVerifier {
  private keyResolver: KeyResolver | null = null;
  private cachedPublicKeyPem: string | null = null;
  private cachedJwksUri: string | null = null;
  private readonly verifiedTokenAgents = new Map<
    string,
    { agentId: string; expiresAt: number }
  >();

  constructor(private readonly configService: ConfigService) {}

  getVerifiedAgentId(token: string): string | null {
    const entry = this.verifiedTokenAgents.get(token);
    if (!entry) {
      return null;
    }
    if (Date.now() / 1000 >= entry.expiresAt) {
      this.verifiedTokenAgents.delete(token);
      return null;
    }
    return entry.agentId;
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    console.log('AUTH check, token length:', token?.length);
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Missing bearer token');
    }

    const issuer = this.configService.getOrThrow<string>('OIDC_ISSUER');
    const resourceUri =
      this.configService.getOrThrow<string>('MCP_RESOURCE_URI');
    const audience =
      this.configService.get<string>('OIDC_AUDIENCE') || resourceUri;
    const maxTtlSeconds = Math.min(
      Number(
        this.configService.get<string>('MCP_MAX_TOKEN_TTL_SECONDS') ||
          DEFAULT_MAX_TOKEN_TTL_SECONDS,
      ),
      DEFAULT_MAX_TOKEN_TTL_SECONDS,
    );

    const resolver = await this.getKeyResolver();

    let payload: JWTPayload;
    try {
      const verified = await jwtVerify(
        token,
        resolver as Parameters<typeof jwtVerify>[1],
        {
          issuer,
          audience,
          clockTolerance: 0,
        },
      );
      payload = verified.payload;
    } catch (err) {
      console.log('AUTH rejected:', (err as Error).message);
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number' ||
      payload.exp <= payload.iat
    ) {
      throw new UnauthorizedException(
        'Access token must include valid iat and exp claims',
      );
    }

    const tokenLifetime = payload.exp - payload.iat;
    if (tokenLifetime > maxTtlSeconds) {
      throw new UnauthorizedException(
        `Access token lifetime (${tokenLifetime}s) exceeds maximum allowed (${maxTtlSeconds}s)`,
      );
    }

    const agentId = this.extractAgentId(payload);
    if (!agentId) {
      throw new UnauthorizedException(
        'Access token missing distinct agent identity (azp, client_id, or sub)',
      );
    }

    const scopes = this.extractScopes(payload);

    if (this.verifiedTokenAgents.size > 1000) {
      this.verifiedTokenAgents.clear();
    }
    this.verifiedTokenAgents.set(token, {
      agentId,
      expiresAt: payload.exp,
    });

    return {
      token,
      clientId: agentId,
      scopes,
      expiresAt: payload.exp,
      resource: new URL(resourceUri),
      extra: {
        agentId,
        sub: payload.sub,
      },
    };
  }

  private extractAgentId(payload: JWTPayload): string | null {
    const candidates = [payload.azp, payload['client_id'], payload.sub];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
    return null;
  }

  private extractScopes(payload: JWTPayload): string[] {
    if (typeof payload.scope === 'string') {
      return payload.scope
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (Array.isArray(payload['scp'])) {
      return payload['scp']
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  }

  private async getKeyResolver(): Promise<KeyResolver> {
    const nodeEnv = this.configService.get<string>('NODE_ENV');
    const isLocalOrTest = nodeEnv === 'development' || nodeEnv === 'test';
    const publicKeyPem = this.configService.get<string>('OIDC_PUBLIC_KEY_PEM');

    if (!isLocalOrTest && publicKeyPem?.trim()) {
      throw new UnauthorizedException(
        'OIDC_PUBLIC_KEY_PEM is disabled outside development and test environments',
      );
    }

    if (isLocalOrTest && publicKeyPem?.trim()) {
      const normalizedPem = publicKeyPem.replace(/\\n/g, '\n');
      if (this.keyResolver && this.cachedPublicKeyPem === normalizedPem) {
        return this.keyResolver;
      }
      this.keyResolver = await importSPKI(normalizedPem, 'RS256');
      this.cachedPublicKeyPem = normalizedPem;
      this.cachedJwksUri = null;
      return this.keyResolver;
    }

    const jwksUri = this.configService.get<string>('OIDC_JWKS_URI');
    if (jwksUri?.trim()) {
      if (this.keyResolver && this.cachedJwksUri === jwksUri) {
        return this.keyResolver;
      }
      this.keyResolver = createRemoteJWKSet(new URL(jwksUri));
      this.cachedJwksUri = jwksUri;
      this.cachedPublicKeyPem = null;
      return this.keyResolver;
    }

    throw new UnauthorizedException(
      isLocalOrTest
        ? 'No OIDC_JWKS_URI or OIDC_PUBLIC_KEY_PEM configured for token verification'
        : 'OIDC_JWKS_URI is required outside development and test environments',
    );
  }
}
