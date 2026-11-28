import { doc, increment, updateDoc, writeBatch } from 'firebase/firestore';
import { db, modoRespaldoLocal } from '../firebase';

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function siguienteCodigo(lista = [], prefijo = 'REG-') {
  const max = lista.reduce((acc, item) => {
    const n = parseInt(String(item.id || '').replace(/\D/g, ''), 10) || 0;
    return Math.max(acc, n);
  }, 0);
  return `${prefijo}${String(max + 1).padStart(2, '0')}`;
}

/**
 * Actualiza el costo unitario de un insumo y registra una entrada en preciosHistoricos.
 */
export async function actualizarPrecioInsumo({
  insumo,
  nuevoCostoUnitario,
  observacion,
  preciosHistoricos,
  codigoForzado,
  onLocalCommit,
}) {
  const costo = Number(nuevoCostoUnitario);
  if (!(costo > 0)) {
    throw new Error('El costo unitario debe ser mayor a 0.');
  }

  const phId = codigoForzado || siguienteCodigo(preciosHistoricos, 'PH-');
  const registroPH = {
    id: phId,
    insId: insumo.id,
    proveedorId: insumo.proveedorId || '',
    fecha: hoyISO(),
    precioUnitario: costo,
    unidad: insumo.unidad,
    observacion: String(observacion || '').trim() || 'Actualización de precio',
  };

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({
      tipo: 'ACTUALIZAR_PRECIO_INSUMO',
      insId: insumo.id,
      costo,
      registroPH,
    });
    return registroPH;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'insumos', insumo.id), {
    costoUnitario: costo,
  });
  batch.set(doc(db, 'preciosHistoricos', phId), registroPH);
  await batch.commit();
  return registroPH;
}

/**
 * Actualiza el precio de venta de un producto del menú oficial.
 */
export async function actualizarPrecioProducto({
  productoId,
  nuevoPrecio,
  onLocalCommit,
}) {
  const precio = Number(nuevoPrecio);
  if (!(precio > 0)) {
    throw new Error('El precio de venta debe ser mayor a 0.');
  }
  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'ACTUALIZAR_PRECIO_PRODUCTO', productoId, precio });
    return;
  }
  await updateDoc(doc(db, 'productos', productoId), { precio });
}

/**
 * Registra una merma y descuenta del inventario en un mismo writeBatch con increment().
 */
export async function registrarMerma({
  insumo,
  cantidad,
  motivo,
  mermasExistentes,
  onLocalCommit,
}) {
  const cant = Number(cantidad);
  if (!(cant > 0)) {
    throw new Error('La cantidad de merma debe ser mayor a 0.');
  }
  if (cant > Number(insumo.stock)) {
    throw new Error('La merma no puede superar el stock actual.');
  }
  if (!String(motivo || '').trim()) {
    throw new Error('Ingresa el motivo de la merma.');
  }

  const merId = siguienteCodigo(mermasExistentes, 'MER-');
  const nuevaMerma = {
    id: merId,
    fecha: hoyISO(),
    insId: insumo.id,
    insumoNombre: insumo.nombre,
    cantidad: cant,
    unidad: insumo.unidad,
    motivo: String(motivo).trim(),
    costoUnitario: Number(insumo.costoUnitario),
  };

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'REGISTRAR_MERMA', merma: nuevaMerma });
    return nuevaMerma;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'mermas', merId), nuevaMerma);
  batch.update(doc(db, 'insumos', insumo.id), {
    stock: increment(-cant),
  });
  await batch.commit();
  return nuevaMerma;
}

export async function actualizarConfiguracion({ config, onLocalCommit }) {
  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'ACTUALIZAR_CONFIG', config });
    return;
  }
  await updateDoc(doc(db, 'configuracion', 'general'), config);
}
