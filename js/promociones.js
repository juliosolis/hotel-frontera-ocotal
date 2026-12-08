export async function obtenerPromociones() {
  const response = await fetch('/api/promociones');
  if (!response.ok) throw new Error('No fue posible cargar las promociones.');
  return (await response.json()).promociones;
}

const list = document.querySelector('#promociones');
const template = document.querySelector('#plantilla-promocion');

if (list && template) {
  const status = document.querySelector('#estado-promociones');
  try {
    const promotions = await obtenerPromociones();
    status.textContent = promotions.length ? '' : 'Actualmente no hay promociones publicadas.';
    for (const promotion of promotions) {
      const card = template.content.cloneNode(true);
      card.querySelector('.titulo').textContent = promotion.titulo;
      card.querySelector('.desc').textContent = promotion.descripcion;
      card.querySelector('.precio').textContent = '$ ' + Number(promotion.precio).toFixed(2);
      card.querySelector('.imagen').href = promotion.img;
      card.querySelector('img').src = promotion.img;
      card.querySelector('img').alt = promotion.titulo;
      list.append(card);
    }
  } catch {
    status.textContent = 'No fue posible cargar las promociones. Intente de nuevo.';
  }
}
