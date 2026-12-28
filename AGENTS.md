# Hotel Frontera Ocotal

## Producción en Cloudflare Pages

- `master` es la rama de producción en GitHub. El sitio ya está publicado en el proyecto `hotel-frontera-ocotal` de Cloudflare Pages.
- La versión de producción se sirve en `https://www.hotelfronteraocotal.com` y `https://hotel-frontera-ocotal.pages.dev`. El dominio sin `www` redirige a `www` conservando la ruta y los parámetros.
- Para publicar en producción, ejecuta `npm run build` y luego `npm run deploy` desde `master`. El script usa `main` como nombre de la rama de producción configurada en Cloudflare Pages.
- El sitio usa HTML, CSS y JavaScript. `scripts/build-pages.js` prepara `.pages-assets/` a partir de los archivos públicos y `pages/`. En `functions/` están las rutas de Cloudflare Pages Functions.
- Las promociones se guardan en D1 y las fotos en Workers KV. Mantén la carga de fotos desde el panel y la integración de reservas con NearbyBooking.
- Mantén las credenciales en los secretos de Cloudflare o en un archivo local ignorado.

## Validación

- Ejecuta `npm test` y `npm run build` para validar los cambios de Cloudflare Pages.
- Verifica en escritorio y móvil los flujos públicos que cambien.
