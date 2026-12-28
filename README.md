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

## Producción y DNS

GoDaddy mantiene el registro de `hotelfronteraocotal.com` y Cloudflare administra su DNS. El dominio público de Pages es `www.hotelfronteraocotal.com`. La zona de Cloudflare usa `davina.ns.cloudflare.com` y `kyree.ns.cloudflare.com`.

Los CNAME de la raíz y de `www` apuntan a `hotel-frontera-ocotal.pages.dev` con proxy activo. La regla [Hotel Frontera | raiz a www HTTPS](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-root-to-www/) aplica un 301 solo a la raíz, conserva la ruta y los parámetros y dirige al visitante a `https://www.hotelfronteraocotal.com`.

Para verificar la redirección, ejecute `curl -i "https://hotelfronteraocotal.com/es/promociones/?prueba=1"`. La respuesta debe incluir el estado 301 y la cabecera `Location: https://www.hotelfronteraocotal.com/es/promociones/?prueba=1`. Compruebe también las páginas del sitemap, el acceso a `/admin/promociones/` y la reserva en NearbyBooking.

Cuando el envío de correo está deshabilitado, Contacto muestra el teléfono y el enlace de correo del hotel. Compruebe el campo `canSend` de `/api/contacto` antes de probar el formulario.

### Volver a GoDaddy como proveedor DNS

1. Consulte el respaldo local de la zona en `reportes/`. Compruebe en GoDaddy el CNAME de `www` hacia Pages, los registros de correo con sus prioridades y los demás alias. El registro de FTP depende del servidor anterior.
2. Revise el reenvío de la raíz a `https://www.hotelfronteraocotal.com`. El reenvío anterior de GoDaddy devolvía 404 en rutas internas sin `www`.
3. Si se activó DNSSEC, retire el registro DS de Cloudflare en el registrador y espere a que expire en las cachés. Después seleccione los servidores predeterminados de GoDaddy. El par original era `ns47.domaincontrol.com` y `ns48.domaincontrol.com`. Verifique la zona en ambos servidores asignados.
4. Compruebe la delegación pública, los registros MX y el acceso por HTTPS a `www`. Mantenga el dominio personalizado de Pages para que el sitio siga funcionando.

## Importación y corte

1. Ejecute `node scripts/exportar-promociones.js` mientras esté accesible el sitio actual. Se generan el SQL, las imágenes y el manifiesto en `.wrangler/legacy-import`.
2. Cargue cada archivo de `imagenes.json` bajo su `key` con `npx wrangler kv key put <key> --namespace-id <id-kv> --remote --path .wrangler/legacy-import/<key>`. Aplique el SQL con `npx wrangler d1 execute hotel-frontera-ocotal --remote --file .wrangler/legacy-import/promociones.sql` o desde la consola de D1.
3. Use ese SQL únicamente para el ensayo o el corte inicial. Reemplaza las promociones de destino. En el corte, pause la edición en el hosting anterior y actualice la exportación antes de entregar el panel de Pages.
4. Compare `/api/promociones` con la exportación y verifique las fotos, los permisos de edición, la entrega de correo y el selector de reservas. Si necesita volver a habilitar el panel anterior después del corte, concilie primero los cambios ya guardados en D1 y KV.
