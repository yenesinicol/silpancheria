/**
 * Redondeo mitad hacia arriba (half-up) únicamente al mostrar valores numéricos.
 */
export function redondearMitadArriba(valor, decimales = 2) {
  const factor = 10 ** decimales;
  return Math.round((Number(valor) + Number.EPSILON) * factor) / factor;
}

export function formatearBs(valor) {
  return `Bs ${redondearMitadArriba(valor, 2).toFixed(2)}`;
}

export function formatearNumero(valor, decimales = 2) {
  return redondearMitadArriba(valor, decimales).toLocaleString('es-BO', {
    maximumFractionDigits: decimales,
  });
}

/**
 * Calcula el costo exacto de un producto sumando cada ingrediente sin redondear
 * los intermedios hasta el final, o según los costos unitarios vigentes.
 */
export function calcularCostoProducto(producto, insumosMap) {
  if (!producto?.receta) return 0;
  return Object.entries(producto.receta).reduce((total, [insId, cantidad]) => {
    const insumo = insumosMap[insId];
    const costoUnit = insumo ? Number(insumo.costoUnitario) : 0;
    return total + Number(cantidad) * costoUnit;
  }, 0);
}

/**
 * Margen bruto = (venta - costo) / venta, sin envase.
 */
export function calcularMargen(precioVenta, costo) {
  if (!precioVenta || precioVenta <= 0) return 0;
  return ((precioVenta - costo) / precioVenta) * 100;
}

export function formatearMargen(precioVenta, costo) {
  return `${redondearMitadArriba(calcularMargen(precioVenta, costo), 1).toFixed(1)}%`;
}
