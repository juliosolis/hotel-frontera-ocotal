import { adminConfig, validSession } from '../../lib/admin-auth.js';

const adminHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
  'X-Frame-Options': 'DENY',
};

export async function onRequest({ request, env, data, next }) {
  const config = adminConfig(env);
  if (!config) return new Response('Administración no disponible.', { status: 503, headers: adminHeaders });

  const { origin, pathname } = new URL(request.url);
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== origin) {
    return new Response('Solicitud no autorizada.', { status: 403, headers: adminHeaders });
  }

  const isLogin = pathname === '/admin/acceso' || pathname === '/admin/acceso/';
  if (!isLogin && !(await validSession(config, request))) {
    if (pathname.startsWith('/admin/api/')) {
      return new Response('Acceso requerido.', { status: 401, headers: adminHeaders });
    }
    return new Response(null, { status: 303, headers: { ...adminHeaders, Location: '/admin/acceso' } });
  }

  data.adminAuth = config;
  const result = await next();
  const response = new Response(result.body, result);
  for (const [name, value] of Object.entries(adminHeaders)) response.headers.set(name, value);
  return response;
}
