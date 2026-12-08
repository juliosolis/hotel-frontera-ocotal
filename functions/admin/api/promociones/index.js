import { guardarPromocion } from '../../../../lib/promociones.js';

export function onRequestPost(context) {
  return guardarPromocion(context);
}
