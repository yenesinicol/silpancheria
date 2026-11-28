export const ESTADOS = {
  PENDIENTE: 'Pendiente',
  EN_PREPARACION: 'En preparación',
  LISTO: 'Listo para despacho',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

export const ROLES = {
  admin: {
    id: 'admin',
    etiqueta: 'Administrador',
    rutaInicio: '/admin',
  },
  mesero: {
    id: 'mesero',
    etiqueta: 'Mesero / Caja',
    rutaInicio: '/mesero',
  },
  cocina: {
    id: 'cocina',
    etiqueta: 'Cocina',
    rutaInicio: '/cocina',
  },
  barra: {
    id: 'barra',
    etiqueta: 'Barra',
    rutaInicio: '/barra',
  },
};

/**
 * Calcula el estado general del pedido a partir de las estaciones involucradas.
 */
export function calcularEstadoGeneral(estados = {}) {
  const valores = Object.values(estados).filter(Boolean);
  if (valores.length === 0) return ESTADOS.PENDIENTE;
  if (valores.every((v) => v === ESTADOS.PENDIENTE)) return ESTADOS.PENDIENTE;
  if (valores.every((v) => v === ESTADOS.LISTO)) return ESTADOS.LISTO;
  return ESTADOS.EN_PREPARACION;
}
