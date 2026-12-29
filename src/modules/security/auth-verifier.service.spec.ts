import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateKeyPairSync } from 'node:crypto';
import { SignJWT } from 'jose';
import { AuthVerifierService } from './auth-verifier.service';

describe('AuthVerifierService (JWKS / local key enforcement)', () => {
  const issuer = 'https://auth.example.com/realms/nec';
  const resourceUri = 'https://mcp.example.com/mcp';

  function createConfig(
    values: Record<string, string | undefined>,
  ): ConfigService {
    return {
      get: (key: string) => values[key],
      getOrThrow: (key: string) => {
        const val = values[key];
        if (!val) throw new Error(`Missing ${key}`);
        return val;
      },
    } as unknown as ConfigService;
  }

  it('rejects OIDC_PUBLIC_KEY_PEM when NODE_ENV is production', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ azp: 'agent-1', scope: 'mcp:read' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-1')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(
        await import('node:crypto').then((c) => c.createPrivateKey(privateKey)),
      );

    const verifier = new AuthVerifierService(
      createConfig({
        NODE_ENV: 'production',
        OIDC_ISSUER: issuer,
        MCP_RESOURCE_URI: resourceUri,
        OIDC_PUBLIC_KEY_PEM: publicKey,
        OIDC_JWKS_URI:
          'https://auth.example.com/realms/nec/protocol/openid-connect/certs',
      }),
    );

    await expect(verifier.verifyAccessToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('allows OIDC_PUBLIC_KEY_PEM when NODE_ENV is test', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ azp: 'agent-1', scope: 'mcp:read' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setAudience(resourceUri)
      .setSubject('agent-1')
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .sign(
        await import('node:crypto').then((c) => c.createPrivateKey(privateKey)),
      );

    const verifier = new AuthVerifierService(
      createConfig({
        NODE_ENV: 'test',
        OIDC_ISSUER: issuer,
        MCP_RESOURCE_URI: resourceUri,
        OIDC_PUBLIC_KEY_PEM: publicKey,
      }),
    );

    const authInfo = await verifier.verifyAccessToken(token);
    expect(authInfo.clientId).toBe('agent-1');
  });
});
