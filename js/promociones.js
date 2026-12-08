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
      card.querySelector('.promotion-title').textContent = promotion.titulo;
      card.querySelector('.promotion-description').textContent = promotion.descripcion;
      card.querySelector('.promotion-price').textContent = '$ ' + Number(promotion.precio).toFixed(2);
      card.querySelector('.promotion-booking').setAttribute('aria-label', 'Reservar: ' + promotion.titulo);
      const photo = card.querySelector('.promotion-photo');
      if (promotion.img && promotion.img !== '/img/logo@2x.png') {
        photo.href = promotion.img;
        photo.setAttribute('aria-label', 'Ampliar foto de ' + promotion.titulo);
        photo.firstElementChild.src = promotion.img;
        photo.firstElementChild.alt = promotion.titulo;
      } else {
        photo.remove();
      }
      list.append(card);
    }
  } catch {
    status.textContent = 'No fue posible cargar las promociones. Intente de nuevo.';
  }
}
