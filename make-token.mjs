import { generateKeyPairSync, createPrivateKey } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { SignJWT } from 'jose';

if (!existsSync('test-private.key')) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  writeFileSync('test-private.key', privateKey, { mode: 0o600 });
  console.error('Add this line to .env:');
  console.error(`OIDC_PUBLIC_KEY_PEM="${publicKey.trim().replace(/\n/g, '\\n')}"`);
}

const token = await new SignJWT({ azp: 'test-agent', scope: 'mcp:read' })
  .setProtectedHeader({ alg: 'RS256' })
  .setIssuer('http://localhost/test-issuer')
  .setAudience('http://localhost:3000/mcp')
  .setIssuedAt()
  .setExpirationTime('15m')
  .sign(createPrivateKey(readFileSync('test-private.key')));

console.log(token);