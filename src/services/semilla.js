import {
  collection,
  doc,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import {
  CONFIGURACION_INICIAL,
  INSUMOS_INICIALES,
  MERMAS_INICIALES,
  PRECIOS_HISTORICOS_INICIALES,
  PRODUCTOS_INICIALES,
  VENTAS_HISTORICAS_INICIALES,
} from '../data/datosIniciales';
import { db } from '../firebase';

/**
 * Carga inicial idempotente: solo inserta si la colección productos está vacía.
 */
export async function inicializarDatosSiVacio() {
  const snap = await getDocs(collection(db, 'productos'));
  if (!snap.empty) return false;
  await cargarPaqueteInicial();
  return true;
}

/**
 * Escribe el paquete oficial completo (sin PH-04 ni PED-101..103).
 */
export async function cargarPaqueteInicial() {
  const batch = writeBatch(db);

  for (const prod of PRODUCTOS_INICIALES) {
    batch.set(doc(db, 'productos', prod.id), prod);
  }
  for (const ins of INSUMOS_INICIALES) {
    batch.set(doc(db, 'insumos', ins.id), ins);
  }
  for (const ph of PRECIOS_HISTORICOS_INICIALES) {
    batch.set(doc(db, 'preciosHistoricos', ph.id), ph);
  }
  for (const merma of MERMAS_INICIALES) {
    batch.set(doc(db, 'mermas', merma.id), merma);
  }
  for (const venta of VENTAS_HISTORICAS_INICIALES) {
    batch.set(doc(db, 'pedidos', venta.id), venta);
  }
  batch.set(doc(db, 'configuracion', 'general'), CONFIGURACION_INICIAL);

  await batch.commit();
}

/**
 * Reinicia la demo al estado oficial inicial (solo para Admin, con confirmación).
 * Elimina pedidos en vivo, precios históricos extra y recomendaciones IA,
 * y restaura insumos, productos, mermas y configuración.
 */
export async function reiniciarDemoCompleta() {
  const colecciones = ['pedidos', 'preciosHistoricos', 'mermas', 'recomendacionesIA'];
  const batchDelete = writeBatch(db);

  for (const col of colecciones) {
    const snap = await getDocs(collection(db, col));
    snap.docs.forEach((d) => batchDelete.delete(d.ref));
  }
  await batchDelete.commit();
  await cargarPaqueteInicial();
}
