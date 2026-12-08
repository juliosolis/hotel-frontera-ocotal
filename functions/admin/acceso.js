import { newSession, passwordMatches } from '../../lib/admin-auth.js';

function loginPage(invalid = false) {
  return new Response([
    '<!doctype html><html lang="es"><head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Acceso a promociones | Hotel Frontera</title>',
    '<link rel="stylesheet" href="/css/bootstrap.min.css">',
    '<link rel="stylesheet" href="/css/admin-promociones.css">',
    '</head><body class="admin-page admin-access"><main class="admin-card admin-login-card">',
    '<img class="admin-login-logo" src="/img/logo@2x.png" alt="Hotel Frontera">',
    '<h1>Acceso a promociones</h1>',
    '<form action="/admin/acceso" method="post" class="admin-login">',
    '<div class="form-group">',
    '<label for="admin-password">Contraseña del panel</label>',
    '<input id="admin-password" name="password" type="password" class="form-control" autocomplete="current-password" required maxlength="43">',
    '</div>',
    invalid ? '<p class="text-danger" role="alert">La contraseña es incorrecta.</p>' : '',
    '<button type="submit" class="btn btn-primary">Iniciar sesión</button>',
    '</form></main>',
    '<footer class="admin-footer"><span>Powered by <a href="https://yuju.nexus/" target="_blank" rel="noopener">YuJu</a></span></footer>',
    '</body></html>',
  ].join('\n'), { status: invalid ? 401 : 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

export function onRequestGet() {
  return loginPage();
}

export async function onRequestPost({ request, data }) {
  if (Number(request.headers.get('Content-Length')) > 4096) {
    return new Response('Solicitud demasiado grande.', { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  if (!(await passwordMatches(data.adminAuth, form?.get('password')))) return loginPage(true);
  return new Response(null, {
    status: 303,
    headers: { Location: '/admin/promociones/', 'Set-Cookie': await newSession(data.adminAuth) },
  });
}
