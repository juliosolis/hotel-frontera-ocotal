import { imageSize } from 'image-size';

export async function listarPromociones({ env }) {
  const { results } = await env.DB.prepare(
    'SELECT id, titulo, precio, descripcion, fecha_creacion, imagen_clave FROM promociones ORDER BY id DESC',
  ).all();
  return Response.json({
    promociones: results.map(({ imagen_clave, ...promocion }) => ({
      ...promocion,
      img: imagen_clave ? `/media/promociones/${imagen_clave}` : '/img/logo@2x.png',
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

function error(msg, status) {
  return Response.json({ success: false, msg }, { status });
}

async function eliminarImagen(namespace, key) {
  if (!key) return;
  try {
    await namespace.delete(key);
  } catch {
    console.error('Could not remove an unreferenced promotion image');
  }
}

async function leerImagen(file) {
  if (file === null || file === '' || (file instanceof File && !file.name && !file.size)) return null;
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
    throw new Error('La imagen debe pesar hasta 5 MiB.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let details;
  try {
    details = imageSize(bytes);
  } catch {
    throw new Error('Solo se permiten imágenes JPG o PNG.');
  }
  if (!['jpg', 'png'].includes(details.type)) throw new Error('Solo se permiten imágenes JPG o PNG.');
  const rotated = [5, 6, 7, 8].includes(details.orientation);
  const [width, height] = rotated ? [details.height, details.width] : [details.width, details.height];
  if (!width || !height || width < height) throw new Error('Solo se permiten imágenes horizontales.');

  return { bytes, key: `${crypto.randomUUID()}.${details.type}` };
}

export async function guardarPromocion({ request, env }, id = null) {
  const form = await request.formData().catch(() => null);
  const titulo = form?.get('titulo');
  const descripcion = form?.get('descripcion');
  const precio = form?.get('precio');
  const amount = typeof precio === 'string' ? precio.trim().replace(/^\$\s*/, '') : '';

  if (typeof titulo !== 'string' || !titulo.trim() || [...titulo.trim()].length > 160 ||
      typeof descripcion !== 'string' || !descripcion.trim() || [...descripcion.trim()].length > 4000 ||
      !/^-?\d+(?:\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(Math.round(Number(amount) * 100))) {
    return error('Revise el título, la descripción y el precio. Use hasta dos decimales en el precio.', 422);
  }

  const previous = id === null ? null : await env.DB.prepare(
    'SELECT imagen_clave, version FROM promociones WHERE id = ?',
  ).bind(id).first();
  if (id !== null && !previous) return error('Promoción no encontrada.', 404);

  let image;
  try {
    image = await leerImagen(form.get('imagen'));
  } catch (problem) {
    return error(problem.message, 422);
  }
  if (image) await env.IMAGES.put(image.key, image.bytes.buffer);

  const values = [titulo.trim(), Number(amount).toFixed(2), descripcion.trim()];
  const result = previous
    ? await env.DB.prepare(
      'UPDATE promociones SET titulo = ?, precio = ?, descripcion = ?, imagen_clave = ?, version = version + 1 WHERE id = ? AND version = ?',
    ).bind(...values, image?.key ?? previous.imagen_clave, id, previous.version).run()
    : await env.DB.prepare(
      "INSERT INTO promociones (titulo, precio, descripcion, imagen_clave, fecha_creacion) VALUES (?, ?, ?, ?, datetime('now', '-6 hours'))",
    ).bind(...values, image?.key ?? null).run();

  if (result.meta.changes !== 1) {
    await eliminarImagen(env.IMAGES, image?.key);
    return error('La promoción cambió durante la edición. Actualice la lista e inténtelo de nuevo.', 409);
  }
  if (previous && image) await eliminarImagen(env.IMAGES, previous.imagen_clave);
  return Response.json({ success: true, msg: 'Promoción guardada correctamente.' }, { status: previous ? 200 : 201 });
}

export async function eliminarPromocion({ env }, id) {
  const deleted = await env.DB.prepare(
    'DELETE FROM promociones WHERE id = ? RETURNING imagen_clave',
  ).bind(id).first();
  if (!deleted) return error('Promoción no encontrada.', 404);
  await eliminarImagen(env.IMAGES, deleted.imagen_clave);
  return Response.json({ success: true, msg: 'Promoción eliminada.' });
}

export function conId(handler) {
  return (context) => {
    const id = Number(context.params.id);
    if (!/^[1-9]\d*$/.test(context.params.id) || !Number.isSafeInteger(id)) {
      return error('Promoción no encontrada.', 404);
    }
    return handler(context, id);
  };
}
