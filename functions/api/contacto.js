const recipient = 'hotelfronterasa@yahoo.com';
const limits = { nombre: 120, email: 254, asunto: 160, mensaje: 4000 };

function reply(msg, status = 200) {
  return Response.json({ success: status === 200, msg }, { status });
}

function mailConfigured(env) {
  return Boolean(env.TURNSTILE_SECRET && env.MAILGUN_API_KEY && env.MAILGUN_DOMAIN && env.MAILGUN_FROM);
}

export function onRequestGet({ env }) {
  return Response.json({ siteKey: env.TURNSTILE_SITE_KEY || null, canSend: mailConfigured(env) }, {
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

  const { TURNSTILE_SECRET, MAILGUN_API_KEY, MAILGUN_DOMAIN, MAILGUN_FROM, MAILGUN_REGION } = env;
  const unavailable = 'No fue posible enviar el mensaje. Intente de nuevo.';
  if (!mailConfigured(env)) {
    return reply(unavailable, 503);
  }

  const token = data.get('cf-turnstile-response');
  const invalidChallenge = 'No fue posible validar el formulario. Complete la verificación e intente de nuevo.';
  if (typeof token !== 'string' || !token || token.length > 2048) return reply(invalidChallenge, 422);

  try {
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: TURNSTILE_SECRET, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    if (!verification.ok) return reply(unavailable, 502);
    const challenge = await verification.json();
    if (!challenge.success || challenge.hostname !== new URL(request.url).hostname || challenge.action !== 'contacto') {
      return reply(invalidChallenge, 422);
    }

    const mail = new FormData();
    mail.set('from', MAILGUN_FROM);
    mail.set('to', env.CONTACT_RECIPIENT?.trim() || recipient);
    mail.set('h:Reply-To', fields.email);
    mail.set('subject', `Contacto Web: ${fields.asunto}`);
    mail.set('text', `De: ${fields.nombre}\nCorreo: ${fields.email}\n\n${fields.mensaje}`);

    const host = MAILGUN_REGION === 'EU' ? 'api.eu.mailgun.net' : 'api.mailgun.net';
    const sent = await fetch(`https://${host}/v3/${encodeURIComponent(MAILGUN_DOMAIN)}/messages`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`api:${MAILGUN_API_KEY}`)}` },
      body: mail,
      signal: AbortSignal.timeout(10000),
    });
    if (sent.ok) return reply('Mensaje enviado correctamente.');
    console.error('Mailgun rejected the contact message', sent.status);
  } catch (error) {
    console.error('Contact service unavailable', error.name);
  }
  return reply(unavailable, 502);
}
