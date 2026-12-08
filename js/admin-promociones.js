import { obtenerPromociones } from './promociones.js';

const form = document.querySelector('#form-promocion');
const heading = document.querySelector('#titulo-formulario');
const cancel = document.querySelector('#cancelar-edicion');
const button = form.querySelector('[type=submit]');
const editImageHelp = document.querySelector('#ayuda-imagen-edicion');
const status = document.querySelector('#estado-formulario');
const list = document.querySelector('#lista-admin-promociones');
const listStatus = document.querySelector('#estado-listado');
let editing = null;
let editControl = null;

function showStatus(message, failure = false) {
  status.className = failure ? 'text-danger' : 'text-success';
  status.textContent = message;
  if (failure) status.focus();
}

function resetForm() {
  form.reset();
  editing = null;
  editControl = null;
  heading.textContent = 'Nueva promoción';
  cancel.hidden = true;
  editImageHelp.hidden = true;
}

function edit(promotion, control) {
  form.reset();
  editing = promotion.id;
  editControl = control;
  heading.textContent = 'Editar promoción';
  for (const field of ['titulo', 'precio', 'descripcion']) {
    form.elements.namedItem(field).value = promotion[field];
  }
  cancel.hidden = false;
  editImageHelp.hidden = false;
  status.textContent = '';
  heading.focus();
}

function action(label, className, handler) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = className;
  control.textContent = label;
  control.addEventListener('click', handler);
  return control;
}

async function refresh() {
  let promotions;
  try {
    promotions = await obtenerPromociones();
  } catch {
    listStatus.textContent = 'No fue posible actualizar el listado. Recargue la página.';
    return;
  }

  list.replaceChildren();
  listStatus.textContent = promotions.length ? '' : 'Actualmente no hay promociones publicadas.';
  for (const promotion of promotions) {
    const item = document.createElement('li');
    item.className = 'promotion-item';
    const photo = document.createElement('img');
    photo.className = 'promotion-photo';
    photo.src = promotion.img;
    photo.alt = '';
    photo.loading = 'lazy';

    const details = document.createElement('div');
    details.className = 'promotion-details';
    const summary = document.createElement('div');
    summary.className = 'promotion-summary';
    const title = document.createElement('h3');
    title.textContent = promotion.titulo;
    const price = document.createElement('p');
    price.className = 'promotion-price';
    price.textContent = '$ ' + Number(promotion.precio).toFixed(2);
    const description = document.createElement('p');
    description.className = 'promotion-description';
    description.textContent = promotion.descripcion;
    summary.append(title, price);
    details.append(summary, description);

    const controls = document.createElement('div');
    controls.className = 'promotion-actions';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Acciones de ' + promotion.titulo);
    controls.append(
      action('Editar', 'btn btn-default', (event) => edit(promotion, event.currentTarget)),
      action('Eliminar', 'btn admin-delete-button', (event) => remove(promotion, event.currentTarget)),
    );
    item.append(photo, details, controls);
    list.append(item);
  }
}

async function mutate(method, id, body) {
  const path = id === null ? form.action : form.action + '/' + id;
  const response = await fetch(path, { method, body, redirect: 'error' });
  if (response.status === 401 || response.status === 403) {
    throw new Error('Su sesión no tiene acceso. Vuelva a abrir el panel e inicie sesión.');
  }
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.msg || 'No fue posible aplicar el cambio.');
  return result.msg;
}

async function remove(promotion, control) {
  if (!confirm('¿Eliminar «' + promotion.titulo + '»?')) return;
  control.disabled = true;
  try {
    const message = await mutate('DELETE', promotion.id);
    if (editing === promotion.id) resetForm();
    showStatus(message);
    await refresh();
    document.querySelector('#estado-formulario').focus();
  } catch (error) {
    showStatus(error instanceof TypeError ? 'No fue posible eliminar la promoción. Intente de nuevo.' : error.message, true);
  } finally {
    control.disabled = false;
  }
}

cancel.addEventListener('click', () => {
  const control = editControl;
  resetForm();
  status.textContent = '';
  (control?.isConnected ? control : heading).focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = editing;
  const body = new FormData(form);
  if (!form.elements.imagen.files.length) body.delete('imagen');
  button.disabled = true;
  button.textContent = 'Guardando…';
  cancel.disabled = true;
  list.inert = true;
  try {
    showStatus(await mutate(id === null ? 'POST' : 'PATCH', id, body));
    resetForm();
    await refresh();
    status.focus();
  } catch (error) {
    showStatus(error instanceof TypeError ? 'No fue posible guardar la promoción. Intente de nuevo.' : error.message, true);
  } finally {
    button.disabled = false;
    button.textContent = 'Guardar promoción';
    cancel.disabled = false;
    list.inert = false;
  }
});

await refresh();
