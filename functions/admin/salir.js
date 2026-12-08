import { clearSession } from '../../lib/admin-auth.js';

export function onRequestPost() {
  return new Response(null, {
    status: 303,
    headers: { Location: '/admin/acceso', 'Set-Cookie': clearSession() },
  });
}
