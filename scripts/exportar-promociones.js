import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { imageSize } from 'image-size';

const origin = 'https://hotelfronteraocotal.com';
const output = resolve('.wrangler/legacy-import');
const sql = (value) => "'" + String(value).replaceAll("'", "''") + "'";

async function download(path) {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('No se pudo descargar ' + path + ' (' + response.status + ')');
  return response;
}

const { success, total, promociones } = await (await download('/api/promociones')).json();
if (!success || !Array.isArray(promociones) || total !== promociones.length) {
  throw new Error('El origen no devolvió un listado completo.');
}

const inserts = [];
const manifest = [];
const ids = new Set();
await mkdir(output, { recursive: true });
for (const promotion of promociones) {
  const { id, titulo, precio, descripcion, fecha_creacion, img } = promotion;
  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(numericId) || ids.has(numericId) ||
      typeof titulo !== 'string' || typeof descripcion !== 'string' || typeof fecha_creacion !== 'string' ||
      !/^-?\d+(?:\.\d+)?$/.test(String(precio))) {
    throw new Error('La exportación contiene una promoción inválida.');
  }
  ids.add(numericId);

  let key = null;
  if (img !== '/img/logo@2x.png') {
    const imagePath = '/img/promociones/' + numericId + '.';
    if (img !== imagePath + 'jpg' && img !== imagePath + 'png') {
      throw new Error('Ruta de imagen no reconocida para la promoción ' + numericId);
    }
    const image = new Uint8Array(await (await download(img)).arrayBuffer());
    const extension = imageSize(image).type;
    if (extension !== 'jpg' && extension !== 'png') throw new Error('Imagen no admitida para ' + numericId);
    const digest = createHash('sha256').update(String(numericId) + ':').update(image).digest('hex');
    key = digest.slice(0, 8) + '-' + digest.slice(8, 12) + '-' + digest.slice(12, 16) + '-' +
      digest.slice(16, 20) + '-' + digest.slice(20, 32) + '.' + extension;
    await writeFile(resolve(output, key), image);
    manifest.push({ id: numericId, key });
  }

  const fields = [numericId, sql(titulo), sql(precio), sql(descripcion), sql(fecha_creacion), key ? sql(key) : 'NULL'];
  inserts.push('INSERT INTO promociones (id, titulo, precio, descripcion, fecha_creacion, imagen_clave) VALUES (' + fields.join(', ') + ');');
}

// The final legacy snapshot replaces all rows. Run only before handing editing to Pages.
await writeFile(resolve(output, 'promociones.sql'), ['DELETE FROM promociones;', ...inserts].join('\n') + '\n');
await writeFile(resolve(output, 'imagenes.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Exportadas ' + ids.size + ' promociones y ' + manifest.length + ' imágenes en .wrangler/legacy-import.');
