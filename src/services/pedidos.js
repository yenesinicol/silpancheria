import {
  doc,
  increment,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, modoRespaldoLocal } from '../firebase';
import { calcularEstadoGeneral, ESTADOS } from '../utils/estados';
import { calcularConsumoInsumos, redondearMitadArriba } from '../utils/formato';

/**
 * Genera el siguiente código correlativo (PED-101, PED-102, ...)
 */
export function siguienteCodigoPedido(pedidosExistentes = []) {
  const maxNum = pedidosExistentes.reduce((max, p) => {
    const num = parseInt(String(p.codigo || p.id || '').replace(/\D/g, ''), 10) || 0;
    return Math.max(max, num);
  }, 100);
  return `PED-${maxNum + 1}`;
}

/**
 * Crea un pedido y descuenta todos los insumos involucrados en un mismo writeBatch
 * usando increment(-cantidad). En modo respaldo local ejecuta el mismo cálculo sobre memoria.
 */
export async function crearPedidoConDescuento({
  pedidosExistentes,
  modalidad,
  paraLlevar,
  items,
  notas,
  metodoPago,
  usuario,
  productosMap,
  insumosMap,
  onLocalCommit,
}) {
  if (!items.length) {
    throw new Error('Agrega al menos un producto al pedido.');
  }

  const consumo = calcularConsumoInsumos(items, paraLlevar, productosMap);
  const faltantes = Object.entries(consumo).filter(([insId, cant]) => {
    const ins = insumosMap[insId];
    return !ins || Number(ins.stock) < cant;
  });

  if (faltantes.length > 0) {
    const detalle = faltantes
      .map(([insId, cant]) => {
        const ins = insumosMap[insId];
        const disp = ins ? Number(ins.stock) : 0;
        const falta = redondearMitadArriba(cant - disp, 2);
        return `${ins?.nombre || insId}: faltan ${falta} ${ins?.unidad || ''}`;
      })
      .join(' · ');
    throw new Error(`Stock insuficiente: ${detalle}`);
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.precioUnitario) * Number(item.cantidad),
    0,
  );

  const tieneCocina = items.some((i) => i.estacion === 'cocina');
  const tieneBarra = items.some((i) => i.estacion === 'barra');
  const estados = {};
  if (tieneCocina) estados.cocina = ESTADOS.PENDIENTE;
  if (tieneBarra) estados.barra = ESTADOS.PENDIENTE;

  const codigo = siguienteCodigoPedido(pedidosExistentes);
  const ahora = Date.now();
  const idDoc = `${codigo}-${ahora}`;

  const nuevoPedido = {
    id: idDoc,
    codigo,
    modalidad,
    paraLlevar: Boolean(paraLlevar),
    items,
    notas: String(notas || '').trim(),
    metodoPago: metodoPago || 'efectivo',
    total: redondearMitadArriba(total, 2),
    consumo,
    meseroUid: usuario?.uid || 'local',
    meseroNombre: usuario?.displayName || usuario?.email || 'Mesero',
    estados,
    estadoGeneral: ESTADOS.PENDIENTE,
    creadoEn: ahora,
    cocinaInicioEn: null,
    cocinaListoEn: null,
    barraInicioEn: null,
    barraListoEn: null,
    entregadoEn: null,
    canceladoEn: null,
    esHistorico: false,
  };

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'CREAR_PEDIDO', pedido: nuevoPedido, consumo });
    return nuevoPedido;
  }

  const batch = writeBatch(db);
  const pedidoRef = doc(db, 'pedidos', idDoc);
  batch.set(pedidoRef, {
    ...nuevoPedido,
    creadoEnServer: serverTimestamp(),
  });

  for (const [insId, cantidad] of Object.entries(consumo)) {
    if (cantidad > 0) {
      batch.update(doc(db, 'insumos', insId), {
        stock: increment(-cantidad),
      });
    }
  }

  await batch.commit();
  return nuevoPedido;
}

/**
 * Cancela un pedido solo si está en Pendiente y repone todo el stock en un writeBatch.
 * No borra el registro del pedido.
 */
export async function cancelarPedidoPendiente({ pedido, onLocalCommit }) {
  if (!pedido || pedido.estadoGeneral !== ESTADOS.PENDIENTE) {
    throw new Error('Solo se pueden cancelar pedidos que estén en Pendiente.');
  }

  const ahora = Date.now();
  const consumo = pedido.consumo || {};

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'CANCELAR_PEDIDO', pedidoId: pedido.id, ahora, consumo });
    return;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'pedidos', pedido.id), {
    estadoGeneral: ESTADOS.CANCELADO,
    canceladoEn: ahora,
  });

  for (const [insId, cantidad] of Object.entries(consumo)) {
    if (cantidad > 0) {
      batch.update(doc(db, 'insumos', insId), {
        stock: increment(cantidad),
      });
    }
  }

  await batch.commit();
}

/**
 * Actualiza únicamente los campos de la estación indicada (cocina o barra)
 * mediante rutas de punto (estados.cocina / estados.barra) para no sobrescribir
 * el estado de la otra estación.
 */
export async function actualizarEstadoEstacion({
  pedido,
  estacion,
  nuevoEstado,
  onLocalCommit,
}) {
  const ahora = Date.now();
  const nuevosEstados = {
    ...(pedido.estados || {}),
    [estacion]: nuevoEstado,
  };
  const nuevoGeneral = calcularEstadoGeneral(nuevosEstados);

  const cambios = {
    [`estados.${estacion}`]: nuevoEstado,
    estadoGeneral: nuevoGeneral,
  };

  if (nuevoEstado === ESTADOS.EN_PREPARACION && !pedido[`${estacion}InicioEn`]) {
    cambios[`${estacion}InicioEn`] = ahora;
  }
  if (nuevoEstado === ESTADOS.LISTO) {
    cambios[`${estacion}ListoEn`] = ahora;
  } else if (nuevoEstado !== ESTADOS.LISTO) {
    cambios[`${estacion}ListoEn`] = null;
  }

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({
      tipo: 'ACTUALIZAR_ESTACION',
      pedidoId: pedido.id,
      estacion,
      nuevoEstado,
      nuevoGeneral,
      cambios,
      ahora,
    });
    return;
  }

  await updateDoc(doc(db, 'pedidos', pedido.id), cambios);
}

/**
 * Marca un pedido como Entregado cuando todas las estaciones terminaron.
 */
export async function marcarPedidoEntregado({ pedido, onLocalCommit }) {
  if (pedido.estadoGeneral !== ESTADOS.LISTO) {
    throw new Error('El pedido aún no está listo en todas las estaciones.');
  }
  const ahora = Date.now();
  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'ENTREGAR_PEDIDO', pedidoId: pedido.id, ahora });
    return;
  }
  await updateDoc(doc(db, 'pedidos', pedido.id), {
    estadoGeneral: ESTADOS.ENTREGADO,
    entregadoEn: ahora,
  });
}
