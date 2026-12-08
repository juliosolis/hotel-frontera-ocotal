import { conId, eliminarPromocion, guardarPromocion } from '../../../../lib/promociones.js';

export const onRequestPatch = conId(guardarPromocion);
export const onRequestDelete = conId(eliminarPromocion);
