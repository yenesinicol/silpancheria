import {
  CheckCircle2,
  Clock,
  Minus,
  Package,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Layout } from '../components/Layout';
import { useAuth } from '../hooks/useAuth';
import { useDatosNegocio } from '../hooks/useDatosNegocio';
import { useReloj } from '../hooks/useReloj';
import {
  cancelarPedidoPendiente,
  crearPedidoConDescuento,
  marcarPedidoEntregado,
  siguienteCodigoPedido,
} from '../services/pedidos';
import { ESTADOS } from '../utils/estados';
import {
  calcularConsumoInsumos,
  formatearBs,
  formatearNumero,
} from '../utils/formato';
import {
  formatearDuracion,
  minutosTranscurridos,
  nivelAlertaTiempo,
} from '../utils/tiempo';

const MODALIDADES_RAPIDAS = [
  'Mesa 1',
  'Mesa 2',
  'Mesa 3',
  'Mesa 4',
  'Mesa 5',
  'Para llevar',
];

export function Mesero() {
  const { usuario } = useAuth();
  const {
    productos,
    insumosMap,
    pedidos,
    configuracion,
    productosMap,
    hayCambiosPendientes,
    errorDatos,
    usandoRespaldoTemporal,
    onLocalCommit,
  } = useDatosNegocio();
  const ahora = useReloj();

  const [modalidad, setModalidad] = useState('Mesa 1');
  const [paraLlevar, setParaLlevar] = useState(false);
  const [metodoPago, setMetodoPago] = useState('efectivo');
  const [notas, setNotas] = useState('');
  const [cantidades, setCantidades] = useState({});
  const [filtroPedidos, setFiltroPedidos] = useState('activos');
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [errorAccion, setErrorAccion] = useState('');

  const itemsCarrito = useMemo(() => {
    return productos
      .filter((p) => (cantidades[p.id] || 0) > 0)
      .map((p) => ({
        productoId: p.id,
        nombre: p.nombre,
        cantidad: cantidades[p.id],
        precioUnitario: Number(p.precio),
        estacion: p.estacion,
      }));
  }, [productos, cantidades]);

  const consumoCarrito = useMemo(
    () => calcularConsumoInsumos(itemsCarrito, paraLlevar, productosMap),
    [itemsCarrito, paraLlevar, productosMap],
  );

  const totalCarrito = useMemo(
    () =>
      itemsCarrito.reduce(
        (sum, it) => sum + Number(it.precioUnitario) * Number(it.cantidad),
        0,
      ),
    [itemsCarrito],
  );

  const maxAdicionalPorProducto = useMemo(() => {
    const resultado = {};
    for (const prod of productos) {
      let maxExtra = Infinity;
      const reqs = { ...(prod.receta || {}) };
      if (paraLlevar && prod.estacion === 'cocina') {
        reqs['INS-13'] = (reqs['INS-13'] || 0) + 1;
      }
      for (const [insId, reqUnit] of Object.entries(reqs)) {
        if (!(reqUnit > 0)) continue;
        const stockActual = Number(insumosMap[insId]?.stock || 0);
        const yaReservado = Number(consumoCarrito[insId] || 0);
        const disponible = Math.max(0, stockActual - yaReservado);
        maxExtra = Math.min(maxExtra, Math.floor(disponible / reqUnit));
      }
      resultado[prod.id] = Number.isFinite(maxExtra) ? maxExtra : 0;
    }
    return resultado;
  }, [productos, insumosMap, consumoCarrito, paraLlevar]);

  const cambiarModalidad = (opcion) => {
    setModalidad(opcion);
    setParaLlevar(opcion.toLowerCase().includes('llevar'));
  };

  const ajustarCantidad = (productoId, delta) => {
    setErrorAccion('');
    setMensaje('');
    setCantidades((prev) => {
      const actual = prev[productoId] || 0;
      const nuevo = Math.max(0, actual + delta);
      if (nuevo === 0) {
        const copia = { ...prev };
        delete copia[productoId];
        return copia;
      }
      return { ...prev, [productoId]: nuevo };
    });
  };

  const manejarEnviarPedido = async (e) => {
    e.preventDefault();
    setOcupado(true);
    setErrorAccion('');
    setMensaje('');
    try {
      const creado = await crearPedidoConDescuento({
        pedidosExistentes: pedidos,
        modalidad: modalidad.trim() || (paraLlevar ? 'Para llevar' : 'Mesa 1'),
        paraLlevar,
        items: itemsCarrito,
        notas,
        metodoPago,
        usuario,
        productosMap,
        insumosMap,
        onLocalCommit,
      });
      setCantidades({});
      setNotas('');
      setMensaje(
        `Pedido ${creado.codigo} enviado (${creado.modalidad}) por ${formatearBs(creado.total)}. Stock descontado en tiempo real.`,
      );
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo registrar el pedido.');
    } finally {
      setOcupado(false);
    }
  };

  const manejarEntregar = async (pedido) => {
    setOcupado(true);
    setErrorAccion('');
    setMensaje('');
    try {
      await marcarPedidoEntregado({ pedido, onLocalCommit });
      setMensaje(`Pedido ${pedido.codigo} marcado como Entregado.`);
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo marcar como entregado.');
    } finally {
      setOcupado(false);
    }
  };

  const manejarCancelar = async (pedido) => {
    const ok = window.confirm(
      `¿Cancelar ${pedido.codigo} (${pedido.modalidad}) y reponer los insumos descontados al inventario?`,
    );
    if (!ok) return;
    setOcupado(true);
    setErrorAccion('');
    setMensaje('');
    try {
      await cancelarPedidoPendiente({ pedido, onLocalCommit });
      setMensaje(`Pedido ${pedido.codigo} cancelado. Stock repuesto en inventario.`);
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo cancelar el pedido.');
    } finally {
      setOcupado(false);
    }
  };

  const pedidosOrdenados = useMemo(() => {
    return [...pedidos].sort(
      (a, b) => Number(b.creadoEn || 0) - Number(a.creadoEn || 0),
    );
  }, [pedidos]);

  const pedidosActivos = useMemo(
    () =>
      pedidosOrdenados.filter(
        (p) =>
          p.estadoGeneral !== ESTADOS.ENTREGADO &&
          p.estadoGeneral !== ESTADOS.CANCELADO,
      ),
    [pedidosOrdenados],
  );

  const pedidosListos = useMemo(
    () =>
      pedidosActivos.filter((p) => p.estadoGeneral === ESTADOS.LISTO),
    [pedidosActivos],
  );

  const pedidosVisibles = useMemo(() => {
    if (filtroPedidos === 'listos') return pedidosListos;
    if (filtroPedidos === 'activos') return pedidosActivos;
    return pedidosOrdenados;
  }, [filtroPedidos, pedidosActivos, pedidosListos, pedidosOrdenados]);

  const kpis = useMemo(() => {
    const entregados = pedidos.filter(
      (p) => p.estadoGeneral === ESTADOS.ENTREGADO,
    );
    const recaudado = entregados.reduce((s, p) => s + Number(p.total || 0), 0);
    return {
      activos: pedidosActivos.length,
      listos: pedidosListos.length,
      entregados: entregados.length,
      recaudado,
    };
  }, [pedidos, pedidosActivos.length, pedidosListos.length]);

  const proximoCodigo = useMemo(
    () => siguienteCodigoPedido(pedidos),
    [pedidos],
  );

  const ambarMin = Number(configuracion?.alertaAmbarMin || 10);
  const rojoMin = Number(configuracion?.alertaRojoMin || 15);

  return (
    <Layout titulo="Mesero / Caja" hayCambiosPendientes={hayCambiosPendientes}>
      {usandoRespaldoTemporal && (
        <div className="alerta-ambar" role="status">
          <strong>Catálogo de referencia activo:</strong> Firestore aún no tiene datos
          cargados. Un administrador puede inicializarlos desde <code>Administración</code>.
        </div>
      )}

      {errorDatos && <div className="alerta-roja">{errorDatos}</div>}
      {errorAccion && <div className="alerta-roja">{errorAccion}</div>}
      {mensaje && <div className="alerta-verde">{mensaje}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-etiqueta">Pedidos activos</span>
          <strong className="kpi-valor">{kpis.activos}</strong>
          <span className="kpi-sub">En cocina / barra</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Listos para entregar</span>
          <strong className="kpi-valor">{kpis.listos}</strong>
          <span className="kpi-sub">Despacho inmediato</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Entregados (total)</span>
          <strong className="kpi-valor">{kpis.entregados}</strong>
          <span className="kpi-sub">Incluye historial</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Ventas cobradas</span>
          <strong className="kpi-valor">{formatearBs(kpis.recaudado)}</strong>
          <span className="kpi-sub">Pedidos entregados</span>
        </div>
      </div>

      <div className="pos-layout">
        <section className="tarjeta">
          <div className="cabecera-seccion">
            <h2>Toma de pedido · {proximoCodigo}</h2>
            <span className="badge badge-neutro">
              Envases disp.: {formatearNumero(insumosMap['INS-13']?.stock || 0)} unid
            </span>
          </div>

          <div className="grupo-campo">
            <span className="campo-etiqueta">Modalidad / Mesa</span>
            <div className="chips-fila">
              {MODALIDADES_RAPIDAS.map((op) => (
                <button
                  key={op}
                  type="button"
                  className={`chip-btn ${modalidad === op ? 'chip-activo' : ''}`}
                  onClick={() => cambiarModalidad(op)}
                >
                  {op}
                </button>
              ))}
            </div>
            <div className="fila-inline" style={{ marginTop: '0.5rem' }}>
              <input
                type="text"
                className="input"
                value={modalidad}
                onChange={(e) => setModalidad(e.target.value)}
                placeholder="Ej. Mesa 7 o Cliente Juan"
                aria-label="Nombre de mesa o modalidad"
              />
              <label className="check-inline">
                <input
                  type="checkbox"
                  checked={paraLlevar}
                  onChange={(e) => setParaLlevar(e.target.checked)}
                />
                <ShoppingBag size={15} />
                <span>Para llevar (descuenta 1 envase por plato)</span>
              </label>
            </div>
          </div>

          <div className="productos-grid" style={{ marginTop: '1rem' }}>
            {productos.map((prod) => {
              const qty = cantidades[prod.id] || 0;
              const maxExtra = maxAdicionalPorProducto[prod.id] ?? 0;
              const sinStock = !prod.disponible || (qty === 0 && maxExtra <= 0);
              return (
                <div
                  key={prod.id}
                  className={`producto-card ${qty > 0 ? 'producto-seleccionado' : ''}`}
                >
                  <div className="producto-top">
                    <span className="badge badge-neutro">
                      {prod.estacion === 'cocina' ? 'Cocina' : 'Barra'}
                    </span>
                    <strong className="producto-precio">
                      {formatearBs(prod.precio)}
                    </strong>
                  </div>
                  <div className="producto-nombre">{prod.nombre}</div>
                  <div className="texto-mini">
                    Stock prep. adicional: {maxExtra} unid
                  </div>
                  <div className="producto-controles">
                    {qty === 0 ? (
                      <button
                        type="button"
                        className="btn btn-primario btn-sm btn-ancho"
                        disabled={sinStock || ocupado}
                        onClick={() => ajustarCantidad(prod.id, 1)}
                      >
                        <Plus size={15} />
                        <span>{sinStock ? 'Sin stock' : 'Agregar'}</span>
                      </button>
                    ) : (
                      <div className="qty-selector">
                        <button
                          type="button"
                          className="btn btn-secundario btn-sm"
                          onClick={() => ajustarCantidad(prod.id, -1)}
                          aria-label={`Quitar ${prod.nombre}`}
                        >
                          <Minus size={14} />
                        </button>
                        <strong>{qty}</strong>
                        <button
                          type="button"
                          className="btn btn-primario btn-sm"
                          disabled={maxExtra <= 0}
                          onClick={() => ajustarCantidad(prod.id, 1)}
                          aria-label={`Agregar más ${prod.nombre}`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="tarjeta">
          <h2>Resumen de caja</h2>
          <form onSubmit={manejarEnviarPedido} className="form-pila">
            {itemsCarrito.length === 0 ? (
              <div className="estado-vacio-info">
                <Package size={18} />
                <span className="texto-suave">
                  Selecciona productos del menú para armar el pedido de{' '}
                  <strong>{modalidad}</strong>.
                </span>
              </div>
            ) : (
              <div className="carrito-lista">
                {itemsCarrito.map((it) => (
                  <div key={it.productoId} className="carrito-fila">
                    <div>
                      <strong>
                        {it.cantidad}× {it.nombre}
                      </strong>
                      <div className="texto-mini">
                        {formatearBs(it.precioUnitario)} c/u · {it.estacion}
                      </div>
                    </div>
                    <div className="carrito-der">
                      <strong>{formatearBs(it.precioUnitario * it.cantidad)}</strong>
                      <button
                        type="button"
                        className="btn-icono"
                        title="Quitar ítem"
                        onClick={() =>
                          setCantidades((prev) => {
                            const copia = { ...prev };
                            delete copia[it.productoId];
                            return copia;
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {Object.keys(consumoCarrito).length > 0 && (
              <div className="caja-datos">
                <strong>Descuento estimado en inventario:</strong>
                <div className="texto-mini">
                  {Object.entries(consumoCarrito)
                    .map(([insId, cant]) => {
                      const ins = insumosMap[insId];
                      return `${ins?.nombre || insId}: ${formatearNumero(cant)} ${ins?.unidad || ''}`;
                    })
                    .join(' · ')}
                </div>
              </div>
            )}

            <label className="grupo-campo">
              <span className="campo-etiqueta">Notas para cocina / barra</span>
              <input
                type="text"
                className="input"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej. Sin locoto, poco arroz, bien cocido..."
              />
            </label>

            <label className="grupo-campo">
              <span className="campo-etiqueta">Método de pago</span>
              <select
                className="input"
                value={metodoPago}
                onChange={(e) => setMetodoPago(e.target.value)}
              >
                <option value="efectivo">Efectivo</option>
                <option value="qr">QR Simple</option>
                <option value="tarjeta">Tarjeta / Transferencia</option>
              </select>
            </label>

            <div className="total-caja">
              <span>Total a cobrar</span>
              <strong>{formatearBs(totalCarrito)}</strong>
            </div>

            <button
              type="submit"
              className="btn btn-primario btn-ancho"
              disabled={ocupado || itemsCarrito.length === 0}
            >
              <Send size={16} />
              <span>Confirmar y enviar pedido</span>
            </button>
          </form>
        </section>
      </div>

      <section className="tarjeta">
        <div className="cabecera-seccion">
          <h2>Seguimiento de pedidos y despacho</h2>
          <div className="chips-fila">
            <button
              type="button"
              className={`chip-btn ${filtroPedidos === 'activos' ? 'chip-activo' : ''}`}
              onClick={() => setFiltroPedidos('activos')}
            >
              Activos ({pedidosActivos.length})
            </button>
            <button
              type="button"
              className={`chip-btn ${filtroPedidos === 'listos' ? 'chip-activo' : ''}`}
              onClick={() => setFiltroPedidos('listos')}
            >
              Listos ({pedidosListos.length})
            </button>
            <button
              type="button"
              className={`chip-btn ${filtroPedidos === 'todos' ? 'chip-activo' : ''}`}
              onClick={() => setFiltroPedidos('todos')}
            >
              Todos e historial ({pedidosOrdenados.length})
            </button>
          </div>
        </div>

        {pedidosVisibles.length === 0 ? (
          <div className="estado-vacio-info">
            <Clock size={18} />
            <div>
              <strong>
                {filtroPedidos === 'listos'
                  ? 'No hay pedidos listos para entregar en este momento.'
                  : 'No hay pedidos activos en curso en este turno.'}
              </strong>
              <p className="texto-suave" style={{ margin: '0.2rem 0 0' }}>
                Crea un pedido arriba o cambia el filtro a{' '}
                <strong>Todos e historial</strong> para ver las ventas registradas (
                <code>PED-098</code> a <code>PED-100</code>).
              </p>
            </div>
          </div>
        ) : (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Modalidad / Tiempo</th>
                  <th>Detalle</th>
                  <th>Estaciones</th>
                  <th>Estado</th>
                  <th>Total</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pedidosVisibles.map((p) => {
                  const esActivo =
                    p.estadoGeneral !== ESTADOS.ENTREGADO &&
                    p.estadoGeneral !== ESTADOS.CANCELADO;
                  const ms =
                    esActivo && p.creadoEn ? Math.max(0, ahora - Number(p.creadoEn)) : 0;
                  const sem = nivelAlertaTiempo(
                    minutosTranscurridos(ms),
                    ambarMin,
                    rojoMin,
                  );

                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.codigo}</strong>
                        <div className="texto-mini">
                          {p.esHistorico ? p.fechaHora : p.metodoPago || 'efectivo'}
                        </div>
                      </td>
                      <td>
                        <div>{p.modalidad}</div>
                        {esActivo && p.creadoEn && (
                          <span className={`reloj-badge reloj-${sem}`}>
                            <Clock size={12} />
                            <span>{formatearDuracion(ms)}</span>
                          </span>
                        )}
                      </td>
                      <td>
                        {(p.items || []).map((it) => (
                          <div key={`${p.id}-${it.productoId}`}>
                            {it.cantidad}× {it.nombre}
                          </div>
                        ))}
                        {p.notas && <div className="texto-mini">Nota: {p.notas}</div>}
                      </td>
                      <td>
                        {p.estados?.cocina && (
                          <div className="texto-mini">
                            Cocina: <strong>{p.estados.cocina}</strong>
                          </div>
                        )}
                        {p.estados?.barra && (
                          <div className="texto-mini">
                            Barra: <strong>{p.estados.barra}</strong>
                          </div>
                        )}
                        {!p.estados && <span className="texto-mini">Histórico</span>}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            p.estadoGeneral === ESTADOS.LISTO ||
                            p.estadoGeneral === ESTADOS.ENTREGADO
                              ? 'badge-verde'
                              : p.estadoGeneral === ESTADOS.CANCELADO
                                ? 'badge-rojo'
                                : p.estadoGeneral === ESTADOS.EN_PREPARACION
                                  ? 'badge-ambar'
                                  : 'badge-neutro'
                          }`}
                        >
                          {p.estadoGeneral}
                        </span>
                      </td>
                      <td>
                        <strong>{formatearBs(p.total)}</strong>
                      </td>
                      <td>
                        <div className="acciones-fila">
                          {p.estadoGeneral === ESTADOS.LISTO && (
                            <button
                              type="button"
                              className="btn btn-primario btn-sm"
                              disabled={ocupado}
                              onClick={() => manejarEntregar(p)}
                            >
                              <CheckCircle2 size={14} />
                              <span>Entregar</span>
                            </button>
                          )}
                          {p.estadoGeneral === ESTADOS.PENDIENTE && (
                            <button
                              type="button"
                              className="btn btn-peligro btn-sm"
                              disabled={ocupado}
                              onClick={() => manejarCancelar(p)}
                            >
                              <XCircle size={14} />
                              <span>Cancelar</span>
                            </button>
                          )}
                          {p.estadoGeneral !== ESTADOS.LISTO &&
                            p.estadoGeneral !== ESTADOS.PENDIENTE && (
                              <span className="texto-mini">—</span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}
