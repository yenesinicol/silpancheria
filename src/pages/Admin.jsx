import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Database,
  DollarSign,
  History,
  PackageMinus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Layout } from '../components/Layout';
import { modoRespaldoLocal } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { useDatosNegocio } from '../hooks/useDatosNegocio';
import {
  calcularConsumoObservado,
  calcularReglaTradicional,
  guardarDecisionIA,
  solicitarRecomendacionIA,
} from '../services/ia';
import {
  actualizarConfiguracion,
  actualizarPrecioInsumo,
  actualizarPrecioProducto,
  registrarMerma,
} from '../services/inventario';
import { inicializarDatosSiVacio, reiniciarDemoCompleta } from '../services/semilla';
import { ESTADOS } from '../utils/estados';
import {
  calcularCostoProducto,
  calcularMargen,
  formatearBs,
  formatearMargen,
  formatearNumero,
} from '../utils/formato';

const PESTANAS = [
  { id: 'menu', etiqueta: 'Menú y Márgenes', icono: TrendingUp },
  { id: 'inventario', etiqueta: 'Inventario, Precios y Mermas', icono: PackageMinus },
  { id: 'ia', etiqueta: 'Compras IA (Gemini)', icono: Sparkles },
  { id: 'operacion', etiqueta: 'Pedidos, Config y Usuarios', icono: Settings },
];

export function Admin() {
  const { usuario } = useAuth();
  const {
    productos,
    insumos,
    pedidos,
    preciosHistoricos,
    mermas,
    configuracion,
    recomendacionesIA,
    usuarios,
    productosMap,
    insumosMap,
    hayCambiosPendientes,
    errorDatos,
    usandoRespaldoTemporal,
    onLocalCommit,
  } = useDatosNegocio();

  const [pestana, setPestana] = useState('menu');
  const [mensaje, setMensaje] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Edición de precios de productos
  const [preciosProdDraft, setPreciosProdDraft] = useState({});

  // Actualización de costo de insumo
  const [insumoPrecioId, setInsumoPrecioId] = useState('INS-01');
  const [nuevoCostoInsumo, setNuevoCostoInsumo] = useState('0.056');
  const [obsPrecio, setObsPrecio] = useState('56.00 Bs/kg — Alza de carne de res (PH-04)');

  // Registro de merma
  const [mermaInsId, setMermaInsId] = useState('INS-07');
  const [mermaCant, setMermaCant] = useState('');
  const [mermaMotivo, setMermaMotivo] = useState('');

  // Asistente IA
  const [consultandoIA, setConsultandoIA] = useState(false);
  const [resultadoIA, setResultadoIA] = useState(null);
  const [cantidadesIAEdit, setCantidadesIAEdit] = useState({});

  // Configuración de alertas
  const [alertaAmbar, setAlertaAmbar] = useState(10);
  const [alertaRojo, setAlertaRojo] = useState(15);

  useEffect(() => {
    setAlertaAmbar(Number(configuracion?.alertaAmbarMin || 10));
    setAlertaRojo(Number(configuracion?.alertaRojoMin || 15));
  }, [configuracion]);

  // KPIs globales
  const kpis = useMemo(() => {
    const entregados = pedidos.filter(
      (p) => p.estadoGeneral === ESTADOS.ENTREGADO,
    );
    const ventasTotales = entregados.reduce(
      (sum, p) => sum + Number(p.total || 0),
      0,
    );
    const bajoMinimo = insumos.filter(
      (i) => Number(i.stock) < Number(i.stockMinimo),
    ).length;
    const margenProm =
      productos.length > 0
        ? productos.reduce((sum, p) => {
            const c = calcularCostoProducto(p, insumosMap);
            return sum + calcularMargen(p.precio, c);
          }, 0) / productos.length
        : 0;
    return {
      ventasTotales,
      pedidosTotales: pedidos.length,
      bajoMinimo,
      margenProm,
    };
  }, [pedidos, insumos, productos, insumosMap]);

  // Datos deterministas para comparar con IA desde el primer instante
  const { consumoTotal, diasObservados } = useMemo(
    () => calcularConsumoObservado(pedidos, productosMap),
    [pedidos, productosMap],
  );

  const reglaTradicional = useMemo(
    () => calcularReglaTradicional(insumos, consumoTotal, diasObservados),
    [insumos, consumoTotal, diasObservados],
  );

  const limpiarAvisos = () => {
    setMensaje('');
    setErrorAccion('');
  };

  const manejarInicializar = async () => {
    limpiarAvisos();
    if (modoRespaldoLocal) {
      setMensaje('Modo respaldo local: el catálogo oficial ya está cargado en memoria.');
      return;
    }
    setOcupado(true);
    try {
      const creado = await inicializarDatosSiVacio();
      setMensaje(
        creado
          ? 'Paquete oficial cargado en Firestore (5 productos, 13 insumos, historial y mermas).'
          : 'Los datos ya estaban inicializados en Firestore.',
      );
    } catch (err) {
      setErrorAccion(`Error al inicializar: ${err.message}`);
    } finally {
      setOcupado(false);
    }
  };

  const manejarReiniciarDemo = async () => {
    const confirmado = window.confirm(
      '¿Reiniciar la demo al estado inicial oficial? Se eliminarán los pedidos en vivo, precios históricos nuevos y recomendaciones de IA.',
    );
    if (!confirmado) return;
    limpiarAvisos();
    if (modoRespaldoLocal) {
      onLocalCommit({ tipo: 'REINICIAR_DEMO' });
      setResultadoIA(null);
      setMensaje('Demo reiniciada en modo respaldo local.');
      return;
    }
    setOcupado(true);
    try {
      await reiniciarDemoCompleta();
      setResultadoIA(null);
      setMensaje('Demo reiniciada al paquete oficial (carne a 48.00 Bs/kg, stock inicial).');
    } catch (err) {
      setErrorAccion(`Error al reiniciar: ${err.message}`);
    } finally {
      setOcupado(false);
    }
  };

  const manejarGuardarPrecioProducto = async (prod) => {
    limpiarAvisos();
    const nuevoPrecio = Number(preciosProdDraft[prod.id] ?? prod.precio);
    setOcupado(true);
    try {
      await actualizarPrecioProducto({
        productoId: prod.id,
        nuevoPrecio,
        onLocalCommit,
      });
      setMensaje(`Precio de "${prod.nombre}" actualizado a ${formatearBs(nuevoPrecio)}.`);
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const manejarActualizarCostoInsumo = async (e) => {
    e.preventDefault();
    limpiarAvisos();
    const insumo = insumosMap[insumoPrecioId];
    if (!insumo) return;
    setOcupado(true);
    try {
      const ph = await actualizarPrecioInsumo({
        insumo,
        nuevoCostoUnitario: nuevoCostoInsumo,
        observacion: obsPrecio,
        preciosHistoricos,
        onLocalCommit,
      });
      setMensaje(
        `Costo de ${insumo.nombre} actualizado a ${Number(nuevoCostoInsumo).toFixed(4)} Bs/${insumo.unidad} (${ph.id}). Costos y márgenes del menú recalculados.`,
      );
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const manejarRegistrarMerma = async (e) => {
    e.preventDefault();
    limpiarAvisos();
    const insumo = insumosMap[mermaInsId];
    if (!insumo) return;
    setOcupado(true);
    try {
      const m = await registrarMerma({
        insumo,
        cantidad: mermaCant,
        motivo: mermaMotivo,
        mermasExistentes: mermas,
        onLocalCommit,
      });
      setMermaCant('');
      setMermaMotivo('');
      setMensaje(
        `Merma ${m.id} registrada (${m.cantidad} ${m.unidad} de ${m.insumoNombre}) y descontada del stock.`,
      );
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const manejarConsultarIA = async () => {
    limpiarAvisos();
    setConsultandoIA(true);
    try {
      const resp = await solicitarRecomendacionIA({
        insumos,
        productos,
        pedidos,
        preciosHistoricos,
      });
      setResultadoIA(resp);
      const draft = {};
      for (const rec of resp.recomendaciones || []) {
        draft[rec.insId] = rec.cantidad;
      }
      setCantidadesIAEdit(draft);
      setMensaje(
        resp.origen.startsWith('Gemini')
          ? 'Recomendación generada con Gemini (Firebase AI Logic).'
          : `Generado con respaldo local ("${resp.origen}"): ${resp.motivoFallback || ''}`,
      );
    } catch (err) {
      setErrorAccion(err.message || 'No se pudo consultar al asistente IA.');
    } finally {
      setConsultandoIA(false);
    }
  };

  const manejarDecisionIA = async (decision) => {
    if (!resultadoIA) return;
    limpiarAvisos();
    setOcupado(true);
    try {
      const recsFinales = (resultadoIA.recomendaciones || []).map((r) => {
        const cant = Number(cantidadesIAEdit[r.insId] ?? r.cantidad);
        const ins = insumosMap[r.insId];
        return {
          ...r,
          cantidad: Number.isFinite(cant) && cant >= 0 ? cant : r.cantidad,
          costoEstimado:
            (Number.isFinite(cant) && cant >= 0 ? cant : r.cantidad) *
            Number(ins?.costoUnitario || 0),
        };
      });

      const reg = await guardarDecisionIA({
        decision,
        origen: resultadoIA.origen,
        resumen: resultadoIA.resumen,
        recomendaciones: recsFinales,
        usuario,
        onLocalCommit,
      });
      setMensaje(`Decisión IA (${decision}) guardada en historial (${reg.id}).`);
    } catch (err) {
      setErrorAccion(err.message || 'No se pudo guardar la decisión de IA.');
    } finally {
      setOcupado(false);
    }
  };

  const manejarGuardarConfig = async (e) => {
    e.preventDefault();
    limpiarAvisos();
    const ambar = Number(alertaAmbar);
    const rojo = Number(alertaRojo);
    if (!(ambar > 0 && rojo > ambar)) {
      setErrorAccion('La alerta roja debe ser mayor que la alerta ámbar (en minutos).');
      return;
    }
    setOcupado(true);
    try {
      await actualizarConfiguracion({
        config: { alertaAmbarMin: ambar, alertaRojoMin: rojo },
        onLocalCommit,
      });
      setMensaje(`Alertas de tiempo actualizadas (Ámbar: ${ambar}m, Rojo: ${rojo}m).`);
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const seleccionarInsumoPrecio = (id) => {
    setInsumoPrecioId(id);
    const ins = insumosMap[id];
    if (ins) {
      setNuevoCostoInsumo(String(ins.costoUnitario));
      setObsPrecio(`Actualización de precio — ${ins.nombre}`);
    }
  };

  return (
    <Layout titulo="Administración" hayCambiosPendientes={hayCambiosPendientes}>
      {modoRespaldoLocal && (
        <div className="alerta-ambar" role="status">
          <strong>Modo respaldo local:</strong> faltan las variables{' '}
          <code>VITE_FIREBASE_*</code> en el entorno. Todas las operaciones funcionan en
          memoria local sin conexión a Firestore.
        </div>
      )}

      {usandoRespaldoTemporal && (
        <div className="alerta-ambar" role="status">
          <strong>Firestore sin datos iniciales:</strong> cargando el catálogo oficial
          localmente mientras se inicializa la base de datos.
        </div>
      )}

      {errorDatos && <div className="alerta-roja">{errorDatos}</div>}
      {errorAccion && <div className="alerta-roja">{errorAccion}</div>}
      {mensaje && <div className="alerta-verde">{mensaje}</div>}

      <div className="acciones-barra">
        <button
          type="button"
          className="btn btn-primario"
          onClick={manejarInicializar}
          disabled={ocupado}
        >
          <Database size={16} />
          <span>Cargar datos iniciales si está vacío</span>
        </button>
        <button
          type="button"
          className="btn btn-peligro"
          onClick={manejarReiniciarDemo}
          disabled={ocupado}
        >
          <RotateCcw size={16} />
          <span>Reiniciar demo</span>
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-etiqueta">Ventas registradas</span>
          <strong className="kpi-valor">{formatearBs(kpis.ventasTotales)}</strong>
          <span className="kpi-sub">Pedidos entregados</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Total pedidos</span>
          <strong className="kpi-valor">{kpis.pedidosTotales}</strong>
          <span className="kpi-sub">Históricos + turno</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Insumos bajo mínimo</span>
          <strong className="kpi-valor">{kpis.bajoMinimo}</strong>
          <span className="kpi-sub">De {insumos.length} registrados</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-etiqueta">Margen bruto promedio</span>
          <strong className="kpi-valor">{kpis.margenProm.toFixed(1)}%</strong>
          <span className="kpi-sub">Recalculado en vivo</span>
        </div>
      </div>

      <div className="tabs-barra" role="tablist" aria-label="Secciones de administración">
        {PESTANAS.map((tab) => {
          const Icono = tab.icono;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={pestana === tab.id}
              className={`tab-btn ${pestana === tab.id ? 'tab-activo' : ''}`}
              onClick={() => setPestana(tab.id)}
            >
              <Icono size={16} />
              <span>{tab.etiqueta}</span>
            </button>
          );
        })}
      </div>

      {pestana === 'menu' && (
        <section className="tarjeta">
          <div className="cabecera-seccion">
            <h2>Menú Oficial, Costos Exactos y Márgenes ({productos.length} productos)</h2>
            <span className="texto-mini">
              El costo unitario excluye envase; se actualiza automáticamente al variar el
              precio de los insumos.
            </span>
          </div>
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Producto</th>
                  <th>Estación</th>
                  <th>Precio Venta (Bs)</th>
                  <th>Costo Base</th>
                  <th>Margen Bruto</th>
                  <th>Guardar</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => {
                  const costo = calcularCostoProducto(p, insumosMap);
                  const valorDraft = preciosProdDraft[p.id] ?? p.precio;
                  return (
                    <tr key={p.id}>
                      <td>
                        <code>{p.id}</code>
                      </td>
                      <td>
                        <strong>{p.nombre}</strong>
                        <div className="texto-mini">
                          {Object.entries(p.receta || {})
                            .map(([id, c]) => `${insumosMap[id]?.nombre || id}: ${c}${insumosMap[id]?.unidad || ''}`)
                            .slice(0, 4)
                            .join(' · ')}
                          {Object.keys(p.receta || {}).length > 4 ? ' …' : ''}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutro">{p.estacion}</span>
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          className="input input-sm"
                          value={valorDraft}
                          onChange={(e) =>
                            setPreciosProdDraft((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                          aria-label={`Precio de ${p.nombre}`}
                        />
                      </td>
                      <td>{formatearBs(costo)}</td>
                      <td>
                        <strong>{formatearMargen(Number(valorDraft || p.precio), costo)}</strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primario btn-sm"
                          disabled={ocupado}
                          onClick={() => manejarGuardarPrecioProducto(p)}
                        >
                          <Save size={14} />
                          <span>Guardar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {pestana === 'inventario' && (
        <>
          <div className="grid-dos">
            <section className="tarjeta">
              <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
                <DollarSign size={18} />
                <h2 style={{ margin: 0 }}>Actualizar costo de insumo</h2>
              </div>
              <form onSubmit={manejarActualizarCostoInsumo} className="form-pila">
                <label className="grupo-campo">
                  <span className="campo-etiqueta">Insumo</span>
                  <select
                    className="input"
                    value={insumoPrecioId}
                    onChange={(e) => seleccionarInsumoPrecio(e.target.value)}
                  >
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.id} — {i.nombre} ({i.costoUnitario.toFixed(4)} Bs/{i.unidad})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="fila-inline">
                  <label className="grupo-campo" style={{ flex: 1 }}>
                    <span className="campo-etiqueta">
                      Nuevo costo unitario (Bs/{insumosMap[insumoPrecioId]?.unidad || 'u'})
                    </span>
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      className="input"
                      value={nuevoCostoInsumo}
                      onChange={(e) => setNuevoCostoInsumo(e.target.value)}
                      required
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-secundario btn-sm"
                    onClick={() => {
                      setInsumoPrecioId('INS-01');
                      setNuevoCostoInsumo('0.056');
                      setObsPrecio('56.00 Bs/kg — Alza de carne de res (PH-04)');
                    }}
                  >
                    Aplicar alza carne (56 Bs/kg)
                  </button>
                </div>

                <label className="grupo-campo">
                  <span className="campo-etiqueta">Observación</span>
                  <input
                    type="text"
                    className="input"
                    value={obsPrecio}
                    onChange={(e) => setObsPrecio(e.target.value)}
                    placeholder="Motivo del cambio de precio"
                  />
                </label>

                <button
                  type="submit"
                  className="btn btn-primario"
                  disabled={ocupado}
                >
                  <Save size={15} />
                  <span>Actualizar precio y registrar histórico</span>
                </button>
              </form>
            </section>

            <section className="tarjeta">
              <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
                <PackageMinus size={18} />
                <h2 style={{ margin: 0 }}>Registrar merma</h2>
              </div>
              <form onSubmit={manejarRegistrarMerma} className="form-pila">
                <label className="grupo-campo">
                  <span className="campo-etiqueta">Insumo afectado</span>
                  <select
                    className="input"
                    value={mermaInsId}
                    onChange={(e) => setMermaInsId(e.target.value)}
                  >
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.id} — {i.nombre} (disp: {formatearNumero(i.stock)} {i.unidad})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grupo-campo">
                  <span className="campo-etiqueta">
                    Cantidad ({insumosMap[mermaInsId]?.unidad || 'u'})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input"
                    value={mermaCant}
                    onChange={(e) => setMermaCant(e.target.value)}
                    placeholder="Ej. 150"
                    required
                  />
                </label>

                <label className="grupo-campo">
                  <span className="campo-etiqueta">Motivo de la merma</span>
                  <input
                    type="text"
                    className="input"
                    value={mermaMotivo}
                    onChange={(e) => setMermaMotivo(e.target.value)}
                    placeholder="Ej. Producto dañado en preparación"
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="btn btn-peligro"
                  disabled={ocupado}
                >
                  <AlertTriangle size={15} />
                  <span>Registrar merma y descontar stock</span>
                </button>
              </form>
            </section>
          </div>

          <section className="tarjeta">
            <h2>Inventario Actual ({insumos.length} insumos)</h2>
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Insumo</th>
                    <th>Proveedor</th>
                    <th>Stock Actual</th>
                    <th>Mínimo</th>
                    <th>Estado</th>
                    <th>Costo Unit.</th>
                  </tr>
                </thead>
                <tbody>
                  {insumos.map((i) => {
                    const bajo = Number(i.stock) < Number(i.stockMinimo);
                    const equiv =
                      i.unidad === 'g'
                        ? `(${(Number(i.costoUnitario) * 1000).toFixed(2)} Bs/kg)`
                        : i.unidad === 'ml'
                          ? `(${(Number(i.costoUnitario) * 1000).toFixed(2)} Bs/L)`
                          : '';
                    return (
                      <tr key={i.id}>
                        <td>
                          <code>{i.id}</code>
                        </td>
                        <td>{i.nombre}</td>
                        <td>{i.proveedor}</td>
                        <td>
                          <strong>
                            {formatearNumero(i.stock)} {i.unidad}
                          </strong>
                        </td>
                        <td>
                          {formatearNumero(i.stockMinimo)} {i.unidad}
                        </td>
                        <td>
                          <span className={`badge ${bajo ? 'badge-rojo' : 'badge-verde'}`}>
                            {bajo ? 'Bajo mínimo' : 'OK'}
                          </span>
                        </td>
                        <td>
                          {Number(i.costoUnitario).toFixed(4)} Bs/{i.unidad}{' '}
                          <span className="texto-mini">{equiv}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid-dos">
            <section className="tarjeta">
              <h2>Historial de Precios ({preciosHistoricos.length})</h2>
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Fecha</th>
                      <th>Insumo</th>
                      <th>Costo</th>
                      <th>Observación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preciosHistoricos.map((ph) => (
                      <tr key={ph.id}>
                        <td>
                          <code>{ph.id}</code>
                        </td>
                        <td>{ph.fecha}</td>
                        <td>{insumosMap[ph.insId]?.nombre || ph.insId}</td>
                        <td>
                          {Number(ph.precioUnitario).toFixed(4)} Bs/{ph.unidad}
                        </td>
                        <td>{ph.observacion}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="tarjeta">
              <h2>Registro de Mermas ({mermas.length})</h2>
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Fecha</th>
                      <th>Insumo</th>
                      <th>Cantidad</th>
                      <th>Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mermas.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <code>{m.id}</code>
                        </td>
                        <td>{m.fecha}</td>
                        <td>{m.insumoNombre}</td>
                        <td>
                          {formatearNumero(m.cantidad)} {m.unidad}
                        </td>
                        <td>{m.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}

      {pestana === 'ia' && (
        <>
          <section className="tarjeta">
            <div className="cabecera-seccion">
              <div>
                <div className="titulo-con-icono">
                  <Bot size={18} />
                  <h2 style={{ margin: 0 }}>
                    Asistente de Compras Inteligentes (Gemini · Firebase AI Logic)
                  </h2>
                </div>
                <p className="texto-suave" style={{ margin: '0.35rem 0 0' }}>
                  Analiza inventario actual, stock mínimo, consumo real de pedidos (
                  {diasObservados} jornada(s) observada(s)) y variación de precios
                  históricos para recomendar cuánto y cuándo comprar.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primario"
                onClick={manejarConsultarIA}
                disabled={consultandoIA || ocupado}
              >
                <Sparkles size={16} />
                <span>
                  {consultandoIA ? 'Consultando a Gemini...' : 'Consultar recomendación IA'}
                </span>
              </button>
            </div>

            {resultadoIA && (
              <div className="ia-resultado">
                <div className="ia-resultado-cabecera">
                  <span
                    className={`badge ${
                      resultadoIA.origen.startsWith('Gemini')
                        ? 'badge-verde'
                        : 'badge-ambar'
                    }`}
                  >
                    Origen: {resultadoIA.origen}
                  </span>
                  {resultadoIA.motivoFallback && (
                    <span className="texto-mini">({resultadoIA.motivoFallback})</span>
                  )}
                </div>

                <p>
                  <strong>Resumen:</strong> {resultadoIA.resumen}
                </p>
                <div className="alerta-ambar">
                  <strong>Limitación declarada:</strong> {resultadoIA.limitacionDeclarada}
                </div>

                {resultadoIA.recomendaciones?.length > 0 ? (
                  <>
                    <div className="tabla-wrap" style={{ marginTop: '0.75rem' }}>
                      <table className="tabla">
                        <thead>
                          <tr>
                            <th>Insumo</th>
                            <th>Cantidad sugerida (editable)</th>
                            <th>Cuándo</th>
                            <th>Costo est.</th>
                            <th>Cobertura</th>
                            <th>Justificación</th>
                          </tr>
                        </thead>
                        <tbody>
                          {resultadoIA.recomendaciones.map((rec) => {
                            const ins = insumosMap[rec.insId];
                            const cant = Number(
                              cantidadesIAEdit[rec.insId] ?? rec.cantidad,
                            );
                            const costo =
                              (Number.isFinite(cant) ? cant : 0) *
                              Number(ins?.costoUnitario || 0);
                            return (
                              <tr key={rec.insId}>
                                <td>
                                  <strong>{ins?.nombre || rec.insId}</strong>
                                  <div className="texto-mini">
                                    Stock actual: {formatearNumero(ins?.stock || 0)}{' '}
                                    {ins?.unidad}
                                  </div>
                                </td>
                                <td>
                                  <div className="fila-inline">
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      className="input input-sm"
                                      value={cantidadesIAEdit[rec.insId] ?? rec.cantidad}
                                      onChange={(e) =>
                                        setCantidadesIAEdit((prev) => ({
                                          ...prev,
                                          [rec.insId]: e.target.value,
                                        }))
                                      }
                                    />
                                    <span>{ins?.unidad}</span>
                                  </div>
                                </td>
                                <td>{rec.cuando}</td>
                                <td>{formatearBs(costo)}</td>
                                <td>
                                  {rec.diasCobertura != null
                                    ? `${rec.diasCobertura.toFixed(1)} días`
                                    : 'N/D'}
                                </td>
                                <td>{rec.justificacion}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="acciones-barra" style={{ marginTop: '0.85rem' }}>
                      <button
                        type="button"
                        className="btn btn-primario"
                        disabled={ocupado}
                        onClick={() => manejarDecisionIA('aprobada')}
                      >
                        <Check size={15} />
                        <span>Aprobar recomendación</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secundario"
                        disabled={ocupado}
                        onClick={() => manejarDecisionIA('editada')}
                      >
                        <Save size={15} />
                        <span>Guardar con ajustes (Editada)</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-peligro"
                        disabled={ocupado}
                        onClick={() => manejarDecisionIA('rechazada')}
                      >
                        <X size={15} />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="alerta-verde" style={{ marginTop: '0.75rem' }}>
                    Todos los insumos tienen cobertura suficiente por ahora.
                  </div>
                )}
              </div>
            )}
          </section>

          <div className="grid-dos">
            <section className="tarjeta">
              <h2>Comparación: Regla Tradicional (sin IA)</h2>
              <p className="texto-suave">
                Regla fija: <em>&ldquo;Si stock &lt; stock mínimo, comprar lo que falta hasta llegar al mínimo&rdquo;</em>.
              </p>
              {reglaTradicional.length === 0 ? (
                <div className="estado-vacio-info">
                  <CheckCircle2 size={18} />
                  <span>
                    Actualmente ningún insumo está por debajo del stock mínimo. La regla
                    tradicional compraría <strong>Bs 0.00</strong> (no anticipa consumo ni
                    variación de precios).
                  </span>
                </div>
              ) : (
                <div className="tabla-wrap">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Insumo</th>
                        <th>Comprar</th>
                        <th>Costo est.</th>
                        <th>Cobertura</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reglaTradicional.map((r) => (
                        <tr key={r.insId}>
                          <td>{r.nombre}</td>
                          <td>
                            {formatearNumero(r.cantidad)} {r.unidad}
                          </td>
                          <td>{formatearBs(r.costoEstimado)}</td>
                          <td>
                            {r.diasCobertura != null
                              ? `${r.diasCobertura.toFixed(1)} días`
                              : 'N/D'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="tarjeta">
              <h2>Consumo Observado en Pedidos</h2>
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th>Consumo total</th>
                      <th>Stock actual</th>
                      <th>Promedio / jornada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {insumos
                      .filter((i) => (consumoTotal[i.id] || 0) > 0)
                      .map((i) => {
                        const tot = consumoTotal[i.id] || 0;
                        return (
                          <tr key={i.id}>
                            <td>{i.nombre}</td>
                            <td>
                              {formatearNumero(tot)} {i.unidad}
                            </td>
                            <td>
                              {formatearNumero(i.stock)} {i.unidad}
                            </td>
                            <td>
                              {formatearNumero(tot / Math.max(1, diasObservados))}{' '}
                              {i.unidad}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="tarjeta">
            <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
              <History size={18} />
              <h2 style={{ margin: 0 }}>
                Historial de Decisiones IA ({recomendacionesIA.length})
              </h2>
            </div>
            {recomendacionesIA.length === 0 ? (
              <div className="estado-vacio-info">
                <Sparkles size={18} />
                <span>
                  Aún no hay decisiones guardadas. Pulsa{' '}
                  <strong>Consultar recomendación IA</strong> arriba y luego aprueba, edita
                  o rechaza la sugerencia para auditarla aquí.
                </span>
              </div>
            ) : (
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Origen</th>
                      <th>Decisión</th>
                      <th>Ítems</th>
                      <th>Resumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recomendacionesIA.map((rec) => (
                      <tr key={rec.id}>
                        <td>
                          <code>{rec.id}</code>
                        </td>
                        <td>{rec.origen}</td>
                        <td>
                          <span
                            className={`badge ${
                              rec.decision === 'aprobada'
                                ? 'badge-verde'
                                : rec.decision === 'editada'
                                  ? 'badge-ambar'
                                  : 'badge-rojo'
                            }`}
                          >
                            {rec.decision}
                          </span>
                        </td>
                        <td>{(rec.recomendaciones || []).length} insumos</td>
                        <td>{rec.resumen}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {pestana === 'operacion' && (
        <>
          <div className="grid-dos">
            <section className="tarjeta">
              <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
                <Settings size={18} />
                <h2 style={{ margin: 0 }}>Alertas de Tiempo en Comandas</h2>
              </div>
              <form onSubmit={manejarGuardarConfig} className="form-pila">
                <label className="grupo-campo">
                  <span className="campo-etiqueta">Alerta Ámbar (minutos)</span>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={alertaAmbar}
                    onChange={(e) => setAlertaAmbar(e.target.value)}
                  />
                </label>
                <label className="grupo-campo">
                  <span className="campo-etiqueta">Alerta Roja (minutos)</span>
                  <input
                    type="number"
                    min="2"
                    className="input"
                    value={alertaRojo}
                    onChange={(e) => setAlertaRojo(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-primario" disabled={ocupado}>
                  <Save size={15} />
                  <span>Guardar configuración</span>
                </button>
              </form>
            </section>

            <section className="tarjeta">
              <div className="titulo-con-icono" style={{ marginBottom: '0.75rem' }}>
                <Users size={18} />
                <h2 style={{ margin: 0 }}>Usuarios y Roles en Firestore</h2>
              </div>
              <p className="texto-suave">
                Por seguridad (<code>firestore.rules</code>), los roles (<code>admin</code>,{' '}
                <code>mesero</code>, <code>cocina</code>, <code>barra</code>) se asignan
                en Firebase Console → Firestore → <code>usuarios</code>.
              </p>
              {usuarios.length === 0 ? (
                <div className="estado-vacio-info">
                  <Users size={18} />
                  <span>
                    {modoRespaldoLocal
                      ? 'En Modo Respaldo Local tienes acceso directo a todas las estaciones desde el menú lateral.'
                      : 'No hay usuarios listados todavía o estás en sesión inicial.'}
                  </span>
                </div>
              ) : (
                <div className="tabla-wrap">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Correo</th>
                        <th>Rol</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usuarios.map((u) => (
                        <tr key={u.id}>
                          <td>{u.nombre || '—'}</td>
                          <td>{u.email}</td>
                          <td>
                            <span className="badge badge-neutro">
                              {u.rol || 'pendiente'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className="tarjeta">
            <h2>Todos los Pedidos ({pedidos.length})</h2>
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
                  {[...pedidos]
                    .sort((a, b) => Number(b.creadoEn || 0) - Number(a.creadoEn || 0))
                    .map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.codigo}</strong>
                          {p.fechaHora && <div className="texto-mini">{p.fechaHora}</div>}
                        </td>
                        <td>{p.modalidad}</td>
                        <td>
                          {(p.items || [])
                            .map((it) => `${it.cantidad}× ${it.nombre}`)
                            .join(', ')}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              p.estadoGeneral === ESTADOS.ENTREGADO ||
                              p.estadoGeneral === ESTADOS.LISTO
                                ? 'badge-verde'
                                : p.estadoGeneral === ESTADOS.CANCELADO
                                  ? 'badge-rojo'
                                  : 'badge-ambar'
                            }`}
                          >
                            {p.estadoGeneral}
                          </span>
                        </td>
                        <td>{formatearBs(p.total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Layout>
  );
}
