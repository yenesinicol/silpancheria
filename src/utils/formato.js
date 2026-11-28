/**
 * Redondeo mitad hacia arriba (half-up) únicamente al mostrar valores numéricos.
 * Se suma un pequeño epsilon para evitar errores binarios como 10.424999999999999.
 */
export function redondearMitadArriba(valor, decimales = 2) {
  const num = Number(valor) || 0;
  const factor = 10 ** decimales;
  const signo = num < 0 ? -1 : 1;
  return (signo * Math.round(Math.abs(num) * factor + 1e-9)) / factor;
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
 * intermedios (redondeo solo al mostrar). No incluye envase.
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

/**
 * Calcula el consumo total de insumos para un arreglo de items y modalidad paraLlevar.
 * Regla: Para llevar descuenta 1 envase (INS-13) por cada plato (estación cocina);
 * las bebidas no consumen envase.
 */
export function calcularConsumoInsumos(items, paraLlevar, productosMap) {
  const consumo = {};
  for (const item of items) {
    const prod = productosMap[item.productoId];
    if (!prod?.receta) continue;
    const qty = Number(item.cantidad) || 0;
    if (qty <= 0) continue;

    for (const [insId, cantPorUnidad] of Object.entries(prod.receta)) {
      consumo[insId] = (consumo[insId] || 0) + Number(cantPorUnidad) * qty;
    }
    if (paraLlevar && prod.estacion === 'cocina') {
      consumo['INS-13'] = (consumo['INS-13'] || 0) + qty;
    }
  }
  return consumo;
}
