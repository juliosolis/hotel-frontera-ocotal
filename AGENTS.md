# Hotel Frontera Ocotal

## Cloudflare Pages

- Haz los cambios de la migración en `codex/cloudflare-pages-hotel-frontera`. Publica la versión de prueba en `hotel-frontera-ocotal.pages.dev`. Mantén `master` y el hosting actual fuera de los cambios de Cloudflare.
- El sitio usa HTML, CSS y JavaScript. `scripts/build-pages.js` prepara `.pages-assets/` a partir de los archivos públicos y `pages/`. En `functions/` están las rutas de Cloudflare Pages Functions.
- Las promociones se guardan en D1 y las fotos en Workers KV. Mantén la carga de fotos desde el panel y la integración de reservas con NearbyBooking.
- Mantén las credenciales en los secretos de Cloudflare o en un archivo local ignorado.

## Validación

- Ejecuta `npm test` y `npm run build` para validar los cambios de Cloudflare Pages.
- Verifica en escritorio y móvil los flujos públicos que cambien.

## Compatibilidad del hosting actual

- El servidor de producción usa Ubuntu 18.04 con PHP 7.2. Todo código PHP nuevo o modificado debe ser compatible con PHP 7.2; no usar funciones, sintaxis ni dependencias introducidas en versiones posteriores.
- Antes de entregar cambios PHP, validar los archivos modificados con `php -l` usando PHP 7.2 o mediante el check de GitHub configurado para esa versión.
