export async function onRequest({ next }) {
  const result = await next();
  const response = new Response(result.body, result);
  response.headers.set('X-Robots-Tag', 'noindex');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
