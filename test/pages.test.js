import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { onRequestGet as verContacto, onRequestPost as enviarContacto } from '../functions/api/contacto.js';
import { onRequest } from '../functions/admin/_middleware.js';
import { onRequestGet as verAcceso, onRequestPost as iniciarSesion } from '../functions/admin/acceso.js';
import { onRequestPost as cerrarSesion } from '../functions/admin/salir.js';
import { onRequestGet as verImagen } from '../functions/media/promociones/[key].js';
import { eliminarPromocion, guardarPromocion, listarPromociones } from '../lib/promociones.js';

const origin = 'https://hotel-frontera-ocotal.pages.dev';

test('el visor de promociones publica las imágenes que usa para sus controles', () => {
  const stylesheet = readFileSync(new URL('../css/lightbox.css', import.meta.url), 'utf8');
  const assets = [...stylesheet.matchAll(/url\(\.\.\/images\/([\w.-]+)\)/g)];
  assert.equal(assets.length, 4);
  for (const [, filename] of assets) {
    const file = readFileSync(new URL('../pages/images/' + filename, import.meta.url));
    const signature = filename.endsWith('.gif') ? '474946' : '89504e470d0a1a0a';
    assert.ok(file.toString('hex').startsWith(signature), filename);
  }
});

test('el widget de NearbyBooking está conectado a los enlaces de reservas y estos conservan su respaldo', () => {
  const publicPages = [
    'es/index.html', 'es/el-hotel.html', 'es/habitaciones.html', 'es/contacto.html',
    'pages/es/promociones/index.html',
  ];

  for (const page of publicPages) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /__nby_opciones|nearby_rel|\/cdn\/widget\.js|\/js\/reservas\.js/, page);
    assert.equal([...html.matchAll(/id="reservas-hotel"/g)].length, 1, page);
    const widgets = [...html.matchAll(/<script\b([^>]*\bsrc="https:\/\/www\.nearbybooking\.com\/widget\.js"[^>]*)>/g)];
    assert.equal(widgets.length, 1, page);
    const [, embed] = widgets[0];
    assert.match(embed, /\bdata-rel-hotel="hotel-frontera-ocotal"/, page);
    assert.match(embed, /\bdata-rel-name="Hotel Frontera Ocotal"/, page);
    assert.match(embed, /\bdata-rel-language="es"/, page);
    assert.match(embed, /\bdata-rel-target="reservas-hotel"/, page);
    assert.match(embed, /\sdefer\s*$/, page);
    const reservationLinks = [...html.matchAll(/<a\b([^>]*)>(?:\s*<i\b[^>]*><\/i>)?\s*RESERVAR\s*<\/a>/gi)];
    assert.ok(reservationLinks.length, page);
    for (const [, attributes] of reservationLinks) {
      assert.match(attributes, /\bhref="\/es\/reservar"/, page);
      assert.match(attributes, /\bdata-rel-open="reservas-hotel"/, page);
    }
    if (page === 'pages/es/promociones/index.html') {
      assert.equal(reservationLinks.length, 1);
      assert.match(html, /<template id="plantilla-promocion">[\s\S]*?<\/h2>[\s\S]*?<footer class="promotion-footer">\s*<p class="promotion-price"><\/p>\s*<a class="promotion-booking"[^>]*>Reservar<\/a>/);
    }
  }

  const redirects = readFileSync(new URL('../pages/_redirects', import.meta.url), 'utf8');
  const bookingRule = redirects.split(/\r?\n/).find((line) => line.startsWith('/es/reservar '));
  assert.ok(bookingRule);
  const [, destination, status] = bookingRule.split(' ');
  const url = new URL(destination);
  assert.equal(url.origin + url.pathname, 'https://rel.nearbybooking.com/rel/');
  assert.equal(status, '302');
  assert.deepEqual(JSON.parse(url.searchParams.get('op')), { cuenta: 74, idioma: 'es', canal: 1 });
});

test('contacto valida Turnstile y requiere confirmación explícita de NearbyBooking', async (t) => {
  const env = {
    TURNSTILE_SITE_KEY: 'publica', TURNSTILE_SECRET: 'privada',
    NEARBYBOOKING_CONTACT_URL: 'https://api.example.com/contacto',
    NEARBYBOOKING_API_KEY: 'llave-de-prueba',
  };
  assert.deepEqual(await verContacto({ env }).json(), { siteKey: 'publica', canSend: true });
  assert.equal((await verContacto({ env: { ...env, NEARBYBOOKING_API_KEY: '' } }).json()).canSend, false);
  const localEnv = { ...env, NEARBYBOOKING_CONTACT_URL: 'http://nearbybooking.test/api/v1/hotels/hotel-nearby/contact' };
  assert.equal((await verContacto({ env: localEnv, request: new Request(origin) }).json()).canSend, false);
  assert.equal((await verContacto({ env: localEnv, request: new Request('http://localhost:8790') }).json()).canSend, true);
  function submit(overrides = {}) {
    const body = new URLSearchParams({
      nombre: 'Prueba', email: 'test@example.com', asunto: 'Consulta', mensaje: 'Mensaje de prueba',
      'cf-turnstile-response': 'token', ...overrides,
    });
    return enviarContacto({ request: new Request(origin + '/api/contacto', { method: 'POST', body }), env });
  }

  let hostname = 'elsewhere.example';
  let provider = () => Response.json({ message: 'El hotel recibió tu mensaje.' }, { status: 201 });
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('siteverify')) return Response.json({ success: true, hostname, action: 'contacto' });
    assert.equal(url, env.NEARBYBOOKING_CONTACT_URL);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer llave-de-prueba');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), {
      name: 'Prueba', email: 'test@example.com', subject: 'Consulta', message: 'Mensaje de prueba',
    });
    return provider();
  });
  assert.equal((await submit({ email: 'invalid' })).status, 422);
  assert.equal(network.mock.callCount(), 0);
  assert.equal((await submit()).status, 422);
  assert.equal(network.mock.callCount(), 1);
  hostname = new URL(origin).hostname;
  const accepted = await submit();
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), {
    success: true, msg: 'Hemos recibido su mensaje. Pronto nos pondremos en contacto con usted.',
  });
  for (const response of [
    Response.json({ message: 'Error' }, { status: 422 }), Response.json({}, { status: 201 }),
    new Response('Error', { status: 201 }),
  ]) {
    provider = () => response;
    const rejected = await submit();
    assert.equal(rejected.status, 502);
    assert.equal((await rejected.json()).success, false);
  }
});

test('promociones publican y sustituyen imágenes sin perder datos por una carga inválida', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../migrations/0001_promociones.sql', import.meta.url), 'utf8'));
  const files = new Map();
  const env = {
    DB: {
      prepare(sql) {
        const statement = database.prepare(sql);
        let args = [];
        return {
          bind(...values) { args = values; return this; },
          first() { return statement.get(...args) ?? null; },
          all() { return { results: statement.all(...args) }; },
          run() { return { meta: statement.run(...args) }; },
        };
      },
    },
    IMAGES: {
      put(key, bytes) { assert.ok(bytes instanceof ArrayBuffer); files.set(key, bytes); },
      get(key, type) {
        assert.equal(type, 'stream');
        return files.has(key) ? new Response(files.get(key)).body : null;
      },
      delete(key) { files.delete(key); },
    },
  };

  const image = new File([readFileSync(new URL('../img/favicon.png', import.meta.url))], 'photo.png');
  function save(id, title, file) {
    const body = new FormData();
    body.set('titulo', title);
    body.set('precio', '9.50');
    body.set('descripcion', 'Descripción de prueba');
    if (file !== undefined) body.set('imagen', file);
    return guardarPromocion({ env, request: new Request(origin, { method: 'POST', body }) }, id);
  }
  async function list() {
    return (await (await listarPromociones({ env })).json()).promociones;
  }

  assert.equal((await save(null, 'Nueva')).status, 201);
  let [created] = await list();
  assert.equal(created.img, '/img/logo@2x.png');
  assert.equal((await save(created.id, 'Con foto', image)).status, 200);
  [created] = await list();
  const originalKey = created.img.split('/').at(-1);
  const response = await verImagen({ env, params: { key: originalKey } });
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(await response.arrayBuffer(), await image.arrayBuffer());
  assert.equal(files.size, 1);
  const storedImage = files.get(originalKey);
  files.delete(originalKey);
  const pendingImage = await verImagen({ env, params: { key: originalKey } });
  assert.equal(pendingImage.status, 503);
  assert.equal(pendingImage.headers.get('Cache-Control'), 'no-store');
  files.set(originalKey, storedImage);

  assert.equal((await save(created.id, 'Cambios inválidos', new File(['not an image'], 'fake.png'))).status, 422);
  assert.deepEqual(await list(), [created]);
  assert.equal((await save(created.id, 'Editada')).status, 200);
  assert.equal((await list())[0].img, created.img);
  assert.equal((await save(created.id, 'Edición con campo vacío', '')).status, 200);
  assert.equal((await list())[0].img, created.img);
  assert.equal((await save(created.id, 'Foto nueva', image)).status, 200);
  assert.equal(files.has(originalKey), false);
  assert.equal(files.size, 1);
  assert.equal((await eliminarPromocion({ env }, created.id)).status, 200);
  assert.equal(files.size, 0);
  assert.deepEqual(await list(), []);
  database.close();
});

test('el panel permite iniciar y cerrar sesión y protege las escrituras', async (t) => {
  const password = 'A'.repeat(43);
  const key = Buffer.alloc(32, 7);
  const proof = createHmac('sha256', key).update('password:' + password).digest('hex');
  const env = { ADMIN_AUTH: JSON.stringify({ key: key.toString('hex'), proof }) };
  const writePath = '/admin/api/promociones/1';

  function request(path, options, handler = () => new Response('Panel')) {
    const context = { request: new Request(origin + path, options), env, data: {} };
    return onRequest({ ...context, next: () => handler(context) });
  }

  const panel = await request('/admin/promociones/');
  assert.equal(panel.status, 303);
  assert.equal(panel.headers.get('Location'), '/admin/acceso');
  assert.equal((await request('/admin/acceso', undefined, verAcceso)).status, 200);
  assert.equal((await request(writePath, { method: 'PATCH', headers: { Origin: origin } })).status, 401);

  function login(value, requestOrigin = origin) {
    return request('/admin/acceso', {
      method: 'POST', headers: { Origin: requestOrigin }, body: new URLSearchParams({ password: value }),
    }, iniciarSesion);
  }
  assert.equal((await login('B'.repeat(43))).status, 401);
  assert.equal((await login(password, 'https://elsewhere.example')).status, 403);
  const loggedIn = await login(password);
  assert.equal(loggedIn.status, 303);
  const sessionCookie = loggedIn.headers.get('Set-Cookie');
  assert.match(sessionCookie, /^__Host-hotel-admin=/);
  assert.match(sessionCookie, /Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Strict$/);
  const cookie = sessionCookie.split(';')[0];
  const forged = cookie.slice(0, -1) + (cookie.endsWith('0') ? '1' : '0');
  assert.equal((await request(writePath, { method: 'PATCH', headers: { Cookie: forged, Origin: origin } })).status, 401);
  assert.equal((await request(writePath, { method: 'PATCH', headers: { Cookie: cookie, Origin: 'https://elsewhere.example' } })).status, 403);
  const response = await request(writePath, { method: 'PATCH', headers: { Cookie: cookie, Origin: origin } });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'Panel');
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');

  const loggedOut = await request('/admin/salir', { method: 'POST', headers: { Cookie: cookie, Origin: origin } }, cerrarSesion);
  assert.equal(loggedOut.status, 303);
  assert.match(loggedOut.headers.get('Set-Cookie'), /^__Host-hotel-admin=; Path=\/; Max-Age=0;/);

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 9 * 60 * 60 * 1000 });
  assert.equal((await request(writePath, { method: 'PATCH', headers: { Cookie: cookie, Origin: origin } })).status, 401);
});
