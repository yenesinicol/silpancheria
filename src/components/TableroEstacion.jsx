import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  CupSoda,
  Flame,
  History,
  Package,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDatosNegocio } from '../hooks/useDatosNegocio';
import { useReloj } from '../hooks/useReloj';
import { actualizarEstadoEstacion } from '../services/pedidos';
import { ESTADOS } from '../utils/estados';
import { formatearBs, formatearNumero } from '../utils/formato';
import { reproducirAvisoNuevoPedido } from '../utils/sonido';
import {
  formatearDuracion,
  minutosTranscurridos,
  nivelAlertaTiempo,
} from '../utils/tiempo';
import { Layout } from './Layout';

export function TableroEstacion({ estacion, titulo }) {
  const {
    productos,
    insumosMap,
    pedidos,
    configuracion,
    hayCambiosPendientes,
    errorDatos,
    usandoRespaldoTemporal,
    onLocalCommit,
  } = useDatosNegocio();

  const ahora = useReloj();
  const [sonidoActivo, setSonidoActivo] = useState(true);
  const [ocupadoId, setOcupadoId] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [errorAccion, setErrorAccion] = useState('');

  const inicializadoRef = useRef(false);
  const idsConocidosRef = useRef(new Set());

  const esCocina = estacion === 'cocina';
  const otraEstacion = esCocina ? 'barra' : 'cocina';

  const comandasActivas = useMemo(() => {
    return pedidos
      .filter(
        (p) =>
          p.estadoGeneral !== ESTADOS.CANCELADO &&
          p.estadoGeneral !== ESTADOS.ENTREGADO &&
          Boolean(p.estados?.[estacion]),
      )
      .sort((a, b) => Number(a.creadoEn || 0) - Number(b.creadoEn || 0));
  }, [pedidos, estacion]);

  const historialEstacion = useMemo(() => {
    return pedidos
      .filter(
        (p) =>
          (p.estadoGeneral === ESTADOS.ENTREGADO ||
            p.estadoGeneral === ESTADOS.CANCELADO) &&
          (p.items || []).some((it) => it.estacion === estacion),
      )
      .sort(
        (a, b) =>
          Number(b.entregadoEn || b.creadoEn || 0) -
          Number(a.entregadoEn || a.creadoEn || 0),
      )
      .slice(0, 10);
  }, [pedidos, estacion]);

  // Aviso sonoro cuando entra una comanda nueva pendiente para esta estación
  useEffect(() => {
    const pendientesIds = comandasActivas
      .filter((p) => p.estados?.[estacion] === ESTADOS.PENDIENTE)
      .map((p) => p.id);

    if (!inicializadoRef.current) {
      idsConocidosRef.current = new Set(pendientesIds);
      inicializadoRef.current = true;
      return;
    }

    const hayNueva = pendientesIds.some((id) => !idsConocidosRef.current.has(id));
    if (hayNueva && sonidoActivo) {
      reproducirAvisoNuevoPedido();
    }
    idsConocidosRef.current = new Set(pendientesIds);
  }, [comandasActivas, estacion, sonidoActivo]);

  const productosEstacion = useMemo(
    () => productos.filter((p) => p.estacion === estacion),
    [productos, estacion],
  );

  const insumosEstacion = useMemo(() => {
    const ids = new Set();
    for (const prod of productosEstacion) {
      for (const insId of Object.keys(prod.receta || {})) {
        ids.add(insId);
      }
    }
    if (esCocina && insumosMap['INS-13']) {
      ids.add('INS-13');
    }
    return Array.from(ids)
      .map((id) => insumosMap[id])
      .filter(Boolean)
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [productosEstacion, insumosMap, esCocina]);

  const conteos = useMemo(() => {
    let pendientes = 0;
    let enPrep = 0;
    let listos = 0;
    for (const p of comandasActivas) {
      const est = p.estados?.[estacion];
      if (est === ESTADOS.PENDIENTE) pendientes += 1;
      else if (est === ESTADOS.EN_PREPARACION) enPrep += 1;
      else if (est === ESTADOS.LISTO) listos += 1;
    }
    return {
      pendientes,
      enPrep,
      listos,
      despachados: historialEstacion.length,
    };
  }, [comandasActivas, historialEstacion, estacion]);

  const cambiarEstado = async (pedido, nuevoEstado) => {
    setOcupadoId(pedido.id);
    setErrorAccion('');
    setMensaje('');
    try {
      await actualizarEstadoEstacion({
        pedido,
        estacion,
        nuevoEstado,
        onLocalCommit,
      });
      setMensaje(`${pedido.codigo} actualizado a "${nuevoEstado}".`);
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo actualizar el estado.');
    } finally {
      setOcupadoId('');
    }
  };

  const ambarMin = Number(configuracion?.alertaAmbarMin || 10);
  const rojoMin = Number(configuracion?.alertaRojoMin || 15);

  return (
    <Layout titulo={titulo} hayCambiosPendientes={hayCambiosPendientes}>
      {usandoRespaldoTemporal && (
        <div className="alerta-ambar" role="status">
          <strong>Catálogo de referencia activo:</strong> Firestore aún no tiene datos
          inicializados. Un administrador puede cargar el paquete oficial desde{' '}
          <code>Administración</code>.
        </div>
      )}

      {errorDatos && <div className="alerta-roja">{errorDatos}</div>}
      {errorAccion && <div className="alerta-roja">{errorAccion}</div>}
      {mensaje && <div className="alerta-verde">{mensaje}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-etiqueta">Pendientes</span>
          <strong className="kpi-valor">{conteos.pendientes}</strong>
          <span className="kpi-sub">Por iniciar</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">En preparación</span>
          <strong className="kpi-valor">{conteos.enPrep}</strong>
          <span className="kpi-sub">En marcha</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Listos para despacho</span>
          <strong className="kpi-valor">{conteos.listos}</strong>
          <span className="kpi-sub">Esperando mesero</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Despachados (historial)</span>
          <strong className="kpi-valor">{conteos.despachados}</strong>
          <span className="kpi-sub">Turno + referencia</span>
        </div>
      </div>

      <section className="tarjeta">
        <div className="cabecera-seccion">
          <div className="titulo-con-icono">
            {esCocina ? <ChefHat size={18} /> : <CupSoda size={18} />}
            <h2>
              Comandas activas de {esCocina ? 'Cocina (Platos)' : 'Barra (Bebidas)'}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-secundario btn-sm"
            onClick={() => setSonidoActivo((v) => !v)}
          >
            {sonidoActivo ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{sonidoActivo ? 'Sonido activo' : 'Sonido silenciado'}</span>
          </button>
        </div>

        {comandasActivas.length === 0 ? (
          <div className="estado-vacio-info">
            <CheckCircle2 size={22} />
            <div>
              <strong>Sin comandas activas en este momento</strong>
              <p className="texto-suave" style={{ margin: '0.2rem 0 0' }}>
                Cuando Mesero / Caja registre un nuevo pedido con{' '}
                {esCocina ? 'platos' : 'bebidas'}, aparecerá aquí automáticamente en
                tiempo real con cronómetro y alerta sonora. Abajo tienes el stock clave y
                el historial reciente de la estación.
              </p>
            </div>
          </div>
        ) : (
          <div className="comandas-grid">
            {comandasActivas.map((pedido) => {
              const estadoEstacion = pedido.estados?.[estacion] || ESTADOS.PENDIENTE;
              const itemsEstacion = (pedido.items || []).filter(
                (i) => i.estacion === estacion,
              );
              const itemsOtra = (pedido.items || []).filter(
                (i) => i.estacion === otraEstacion,
              );
              const estadoOtra = pedido.estados?.[otraEstacion];
              const msTranscurridos = Math.max(
                0,
                ahora - Number(pedido.creadoEn || ahora),
              );
              const mins = minutosTranscurridos(msTranscurridos);
              const semaforo = nivelAlertaTiempo(mins, ambarMin, rojoMin);
              const ocupado = ocupadoId === pedido.id;

              return (
                <article
                  key={pedido.id}
                  className={`comanda-card comanda-semaforo-${semaforo}`}
                >
                  <div className="comanda-cabecera">
                    <div>
                      <span className="comanda-codigo">{pedido.codigo}</span>
                      <span className="comanda-modalidad">{pedido.modalidad}</span>
                      {pedido.paraLlevar && (
                        <span className="badge badge-ambar">Para llevar</span>
                      )}
                    </div>
                    <span
                      className={`reloj-badge reloj-${semaforo}`}
                      title={`Alerta ámbar >= ${ambarMin}m, rojo >= ${rojoMin}m`}
                    >
                      <Clock size={14} />
                      <span>{formatearDuracion(msTranscurridos)}</span>
                    </span>
                  </div>

                  <div className="comanda-estado-fila">
                    <span
                      className={`badge ${
                        estadoEstacion === ESTADOS.LISTO
                          ? 'badge-verde'
                          : estadoEstacion === ESTADOS.EN_PREPARACION
                            ? 'badge-ambar'
                            : 'badge-neutro'
                      }`}
                    >
                      {estadoEstacion}
                    </span>
                    {itemsOtra.length > 0 && estadoOtra && (
                      <span className="texto-mini">
                        {otraEstacion === 'barra' ? 'Barra' : 'Cocina'}: {estadoOtra}
                      </span>
                    )}
                  </div>

                  <ul className="comanda-items">
                    {itemsEstacion.map((it) => (
                      <li key={`${pedido.id}-${it.productoId}`}>
                        <span className="comanda-qty">{it.cantidad}×</span>
                        <span>{it.nombre}</span>
                      </li>
                    ))}
                  </ul>

                  {pedido.notas && (
                    <div className="comanda-notas">
                      <AlertTriangle size={14} />
                      <span>{pedido.notas}</span>
                    </div>
                  )}

                  <div className="comanda-acciones">
                    {estadoEstacion === ESTADOS.PENDIENTE && (
                      <button
                        type="button"
                        className="btn btn-primario btn-ancho"
                        disabled={ocupado}
                        onClick={() => cambiarEstado(pedido, ESTADOS.EN_PREPARACION)}
                      >
                        <Flame size={16} />
                        <span>Iniciar preparación</span>
                      </button>
                    )}

                    {estadoEstacion === ESTADOS.EN_PREPARACION && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primario btn-ancho"
                          disabled={ocupado}
                          onClick={() => cambiarEstado(pedido, ESTADOS.LISTO)}
                        >
                          <CheckCircle2 size={16} />
                          <span>Listo para despacho</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secundario btn-sm"
                          disabled={ocupado}
                          onClick={() => cambiarEstado(pedido, ESTADOS.PENDIENTE)}
                        >
                          <RotateCcw size={14} />
                          <span>Pendiente</span>
                        </button>
                      </>
                    )}

                    {estadoEstacion === ESTADOS.LISTO && (
                      <div className="comanda-listo-pie">
                        <span className="badge badge-verde">
                          Listo · esperando entrega
                        </span>
                        <button
                          type="button"
                          className="btn btn-secundario btn-sm"
                          disabled={ocupado}
                          onClick={() => cambiarEstado(pedido, ESTADOS.EN_PREPARACION)}
                        >
                          Reabrir
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid-dos">
        <section className="tarjeta">
          <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
            <Package size={18} />
            <h2 style={{ margin: 0 }}>Insumos clave de la estación</h2>
          </div>
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Insumo</th>
                  <th>Stock actual</th>
                  <th>Mínimo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {insumosEstacion.map((ins) => {
                  const bajo = Number(ins.stock) < Number(ins.stockMinimo);
                  return (
                    <tr key={ins.id}>
                      <td>
                        <strong>{ins.nombre}</strong>
                        <div className="texto-mini">
                          <code>{ins.id}</code>
                        </div>
                      </td>
                      <td>
                        {formatearNumero(ins.stock)} {ins.unidad}
                      </td>
                      <td>
                        {formatearNumero(ins.stockMinimo)} {ins.unidad}
                      </td>
                      <td>
                        <span className={`badge ${bajo ? 'badge-rojo' : 'badge-verde'}`}>
                          {bajo ? 'Bajo mínimo' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="tarjeta">
          <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
            <History size={18} />
            <h2 style={{ margin: 0 }}>Historial reciente de la estación</h2>
          </div>
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Modalidad</th>
                  <th>Ítems</th>
                  <th>Estado</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {historialEstacion.map((p) => {
                  const itemsPropios = (p.items || []).filter(
                    (it) => it.estacion === estacion,
                  );
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.codigo}</strong>
                        {p.fechaHora && (
                          <div className="texto-mini">{p.fechaHora}</div>
                        )}
                      </td>
                      <td>{p.modalidad}</td>
                      <td>
                        {itemsPropios.map((it) => (
                          <div key={`${p.id}-${it.productoId}`}>
                            {it.cantidad}× {it.nombre}
                          </div>
                        ))}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            p.estadoGeneral === ESTADOS.CANCELADO
                              ? 'badge-rojo'
                              : 'badge-verde'
                          }`}
                        >
                          {p.estadoGeneral}
                        </span>
                      </td>
                      <td>{formatearBs(p.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Layout>
  );
}
