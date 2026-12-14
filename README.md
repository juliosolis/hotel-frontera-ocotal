# Hotel Frontera en Cloudflare Pages

Pages publica el sitio HTML y ejecuta en JavaScript el formulario de contacto y las promociones. Las páginas públicas incluyen el widget de NearbyBooking para Hotel Frontera Ocotal. Los enlaces `/es/reservar` abren directamente el motor de la cuenta 74 cuando el widget no está disponible.

## Desarrollo

Con Node.js 24, ejecute `npm ci`, `npm test` y `npm run build`. `npm run dev` inicia Pages con D1 y Workers KV locales. El sitio generado queda en `.pages-assets` y el código de servidor está en `functions`.

## Configuración

| Nombre | Valor |
| --- | --- |
| `DB` | Binding a D1. En una base nueva, aplicar `migrations/0001_promociones.sql`. |
| `IMAGES` | Binding al espacio de nombres Workers KV de fotos de promociones. Use un espacio de nombres separado para Preview. |
| `ADMIN_AUTH` | Secreto cifrado de Pages con un JSON que contiene `key` y `proof`. Usar una clave aleatoria de 32 bytes en hexadecimal y una contraseña aleatoria de 32 bytes en base64url. `proof` es el HMAC-SHA-256 en hexadecimal de `password:` seguido de la contraseña, usando la clave en bytes. |
| `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET` | Claves del widget habilitado en el hostname del sitio. Guardar el secreto como variable cifrada. |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_FROM` y `MAILGUN_REGION` | Clave de envío cifrada, dominio verificado, remitente autorizado y región US o EU. |
| `CONTACT_RECIPIENT` | Destinatario opcional por entorno. Para una prueba, use un buzón autorizado y quite la variable al terminar para devolver los mensajes al correo del hotel. |

El acceso del personal está en `/admin/promociones/`. Use una contraseña generada para cada entorno, compártala solo con los editores y manténgala fuera del repositorio. Al rotar `ADMIN_AUTH` con una clave nueva, las sesiones anteriores dejan de ser válidas.

Use fecha de compatibilidad `2026-12-08`. Genere los assets y publique con `npm run deploy`. Para ensayar con recursos separados, configure los bindings de Preview y despliegue con `npx wrangler pages deploy .pages-assets --project-name hotel-frontera-ocotal --branch qa`. Turnstile debe reconocer el hostname donde se pruebe.

## Importación y corte

1. Ejecute `node scripts/exportar-promociones.js` mientras esté accesible el sitio actual. Se generan el SQL, las imágenes y el manifiesto en `.wrangler/legacy-import`.
2. Cargue cada archivo de `imagenes.json` bajo su `key` con `npx wrangler kv key put <key> --namespace-id <id-kv> --remote --path .wrangler/legacy-import/<key>`. Aplique el SQL con `npx wrangler d1 execute hotel-frontera-ocotal --remote --file .wrangler/legacy-import/promociones.sql` o desde la consola de D1.
3. Use ese SQL únicamente para el ensayo o el corte inicial. Reemplaza las promociones de destino. En el corte, pause la edición en el hosting anterior y actualice la exportación antes de entregar el panel de Pages.
4. Compare `/api/promociones` con la exportación y verifique las fotos, los permisos de edición, la entrega de correo y el selector de reservas. Si necesita volver a habilitar el panel anterior después del corte, concilie primero los cambios ya guardados en D1 y KV.
