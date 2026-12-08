import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { onRequestPost as enviarContacto } from '../functions/api/contacto.js';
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

test('el widget se muestra al iniciar bien y el error del proveedor se descarta', () => {
  const script = readFileSync(new URL('../js/reservas.js', import.meta.url), 'utf8');
  for (const ready of [true, false]) {
    let observe;
    let cleared = false;
    const dialog = { querySelector: () => ({}) };
    const container = {
      dataset: {},
      hasChildNodes: () => true,
      querySelector: () => ready ? dialog : null,
      replaceChildren: () => { cleared = true; },
    };
    const document = {
      body: {},
      head: { append(node) { assert.match(node.src, /nearbybooking\.com\/cdn\/widget\.js$/); } },
      addEventListener() {},
      createElement: () => ({ addEventListener() {} }),
      getElementById: () => container,
    };
    const window = {};
    class MutationObserver {
      constructor(callback) { observe = callback; }
      observe() {}
      disconnect() {}
    }
    runInNewContext(script, { document, window, MutationObserver });
    observe();
    assert.equal(window.__nby_opciones.cuenta, 74);
    assert.equal(Object.hasOwn(container.dataset, 'bookingReady'), ready);
    assert.equal(cleared, !ready);
  }
});

test('todas las páginas públicas cargan el widget protegido y conservan el enlace de reservas', () => {
  const publicPages = [
    'es/index.html', 'es/el-hotel.html', 'es/habitaciones.html', 'es/contacto.html',
    'pages/es/promociones/index.html',
  ];

  for (const page of publicPages) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /__nby_opciones|nearby_rel|\/cdn\/widget\.js/, page);
    assert.match(html, /<script type="module" src="\/js\/reservas\.js"><\/script>/, page);
    const reservationLinks = [...html.matchAll(/<a\b([^>]*)>(?:\s*<i\b[^>]*><\/i>)?\s*RESERVAR\s*<\/a>/gi)];
    assert.ok(reservationLinks.length, page);
    for (const [, attributes] of reservationLinks) assert.match(attributes, /\bhref="\/es\/reservar"/, page);
    if (page === 'pages/es/promociones/index.html') {
      assert.equal(reservationLinks.length, 1);
      assert.match(html, /<template id="plantilla-promocion">[\s\S]*?<\/h2>[\s\S]*?<footer class="promotion-footer">\s*<p class="promotion-price"><\/p>\s*<a class="promotion-booking" href="\/es\/reservar">Reservar<\/a>/);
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

test('contacto valida antes de enviar y distingue aceptación de fallo del proveedor', async (t) => {
  const env = {
    TURNSTILE_SECRET: 'test', MAILGUN_API_KEY: 'test', MAILGUN_DOMAIN: 'mail.example.com',
    MAILGUN_FROM: 'Hotel Frontera <web@mail.example.com>',
  };
  function submit(overrides = {}) {
    const body = new URLSearchParams({
      nombre: 'Prueba', email: 'test@example.com', asunto: 'Consulta', mensaje: 'Mensaje de prueba',
      'cf-turnstile-response': 'token', ...overrides,
    });
    return enviarContacto({ request: new Request(origin + '/api/contacto', { method: 'POST', body }), env });
  }

  let hostname = 'elsewhere.example';
  let mailStatus = 200;
  let destination = 'hotelfronterasa@yahoo.com';
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('siteverify')) return Response.json({ success: true, hostname, action: 'contacto' });
    assert.equal(options.body.get('to'), destination);
    assert.equal(options.body.get('h:Reply-To'), 'test@example.com');
    return new Response(null, { status: mailStatus });
  });
  assert.equal((await submit({ email: 'invalid' })).status, 422);
  assert.equal(network.mock.callCount(), 0);
  assert.equal((await submit()).status, 422);
  assert.equal(network.mock.callCount(), 1);
  hostname = new URL(origin).hostname;
  assert.equal((await submit()).status, 200);
  env.CONTACT_RECIPIENT = 'demo@example.com';
  destination = 'demo@example.com';
  assert.equal((await submit()).status, 200);
  mailStatus = 503;
  assert.equal((await submit()).status, 502);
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
