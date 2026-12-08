import { createRemoteJWKSet, jwtVerify } from 'jose';

let issuer;
let keys;

export async function onRequest({ request, env, next }) {
  const { ACCESS_ISSUER, ACCESS_AUD } = env;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
  if (!ACCESS_ISSUER || !ACCESS_AUD) return new Response('Administración no disponible.', { status: 503, headers });
  if (!token) return new Response('Acceso requerido.', { status: 401, headers });

  try {
    if (issuer !== ACCESS_ISSUER) {
      keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', ACCESS_ISSUER));
      issuer = ACCESS_ISSUER;
    }
    const { payload } = await jwtVerify(token, keys, {
      issuer: ACCESS_ISSUER,
      audience: ACCESS_AUD,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'email'],
    });
    if (typeof payload.email !== 'string' || !payload.email) throw new Error('Missing user identity');
  } catch {
    return new Response('Acceso requerido.', { status: 401, headers });
  }

  if (!['GET', 'HEAD'].includes(request.method) &&
      request.headers.get('Origin') !== new URL(request.url).origin) {
    return new Response('Solicitud no autorizada.', { status: 403, headers });
  }

  const result = await next();
  const response = new Response(result.body, result);
  response.headers.set('Cache-Control', headers['Cache-Control']);
  response.headers.set('X-Robots-Tag', headers['X-Robots-Tag']);
  response.headers.set('X-Frame-Options', 'DENY');
  return response;
}
