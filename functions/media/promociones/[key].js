export async function onRequestGet({ env, params }) {
  const { key } = params;
  if (!/^[a-f0-9-]{36}\.(jpg|png)$/i.test(key)) return new Response(null, { status: 404 });

  const published = await env.DB.prepare(
    'SELECT id FROM promociones WHERE imagen_clave = ?',
  ).bind(key).first();
  if (!published) return new Response(null, { status: 404 });

  const image = await env.IMAGES.get(key, 'stream');
  if (!image) {
    return new Response(null, {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' },
    });
  }
  return new Response(image, {
    headers: {
      'Content-Type': key.endsWith('.png') ? 'image/png' : 'image/jpeg',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}
