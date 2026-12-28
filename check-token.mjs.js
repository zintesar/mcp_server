
import { config } from 'dotenv';
import { importSPKI, jwtVerify, decodeJwt } from 'jose';
 
config();
const token = (process.argv[2] || '').replace(/^Bearer\s+/i, '');
const e = process.env;
 
try {
  const c = decodeJwt(token);
  console.log('token  issuer  :', c.iss);
  console.log('.env   issuer  :', e.OIDC_ISSUER);
  console.log('token  audience:', c.aud);
  console.log('.env   audience:', e.OIDC_AUDIENCE || e.MCP_RESOURCE_URI);
  console.log('minutes left   :', ((c.exp - Date.now() / 1000) / 60).toFixed(1));
  if (!e.OIDC_PUBLIC_KEY_PEM) throw new Error('OIDC_PUBLIC_KEY_PEM is not set in .env');
  const key = await importSPKI(e.OIDC_PUBLIC_KEY_PEM.replace(/\\n/g, '\n'), 'RS256');
  await jwtVerify(token, key, { issuer: e.OIDC_ISSUER, audience: e.OIDC_AUDIENCE || e.MCP_RESOURCE_URI });
  console.log('RESULT: token matches .env. Restart the server and try again.');
} catch (err) {
  console.log('RESULT:', err.message);
}
 