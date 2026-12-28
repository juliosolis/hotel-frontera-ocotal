const limits = { nombre: 120, email: 254, asunto: 160, mensaje: 4000 };

function reply(msg, status = 200) {
  return Response.json({ success: status === 200, msg }, { status });
}

function contactEndpoint(env, request) {
  if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET || !env.NEARBYBOOKING_API_KEY?.trim()) return null;
  const url = URL.parse(env.NEARBYBOOKING_CONTACT_URL);
  if (!url || url.username || url.password) return null;
  if (url.protocol === 'https:') return url.href;
  const local = request && ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);
  if (local && url.protocol === 'http:' && ['127.0.0.1', 'nearbybooking.test'].includes(url.hostname)) {
    return url.href;
  }
  return null;
}

export function onRequestGet({ env, request }) {
  return Response.json({ siteKey: env.TURNSTILE_SITE_KEY || null, canSend: Boolean(contactEndpoint(env, request)) }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function onRequestPost({ request, env }) {
  const data = await request.formData().catch(() => null);
  if (!data) return reply('Por favor revise los campos requeridos.', 422);

  const fields = {};
  for (const [name, limit] of Object.entries(limits)) {
    const value = data.get(name);
    if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > limit) {
      return reply('Por favor revise los campos requeridos.', 422);
    }
    fields[name] = value.trim();
  }

  if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/u.test(fields.email)) {
    return reply('Ingrese un correo electrónico válido.', 422);
  }
  if (/[\r\n]/.test(fields.asunto)) return reply('Revise el asunto del mensaje.', 422);

  const endpoint = contactEndpoint(env, request);
  const unavailable = 'No fue posible enviar el mensaje. Intente de nuevo.';
  if (!endpoint) {
    return reply(unavailable, 503);
  }

  const token = data.get('cf-turnstile-response');
  const invalidChallenge = 'No fue posible validar el formulario. Complete la verificación e intente de nuevo.';
  if (typeof token !== 'string' || !token || token.length > 2048) return reply(invalidChallenge, 422);

  try {
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    if (!verification.ok) return reply(unavailable, 502);
    const challenge = await verification.json();
    const hostname = new URL(request.url).hostname;
    // Turnstile devuelve example.com sin action cuando se usan sus claves de prueba.
    const localTest = (hostname === 'localhost' || hostname === '127.0.0.1')
      && challenge.metadata?.result_with_testing_key === true && challenge.hostname === 'example.com';
    if (!challenge.success || (!localTest && (challenge.hostname !== hostname || challenge.action !== 'contacto'))) {
      return reply(invalidChallenge, 422);
    }

    const sent = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.NEARBYBOOKING_API_KEY.trim()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        name: fields.nombre,
        email: fields.email,
        subject: fields.asunto,
        message: fields.mensaje,
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
    const result = sent.status === 201 ? await sent.json() : null;
    if (typeof result?.message === 'string' && result.message.trim()) {
      return reply('Hemos recibido su mensaje. Pronto nos pondremos en contacto con usted.');
    }
    console.error('NearbyBooking did not confirm the contact message', sent.status);
  } catch (error) {
    console.error('Contact service unavailable', error.name);
  }
  return reply(unavailable, 502);
}
