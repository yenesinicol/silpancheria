import { Database, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Layout } from '../components/Layout';
import {
  INSUMOS_INICIALES,
  PRODUCTOS_INICIALES,
} from '../data/datosIniciales';
import { modoRespaldoLocal } from '../firebase';
import {
  inicializarDatosSiVacio,
  reiniciarDemoCompleta,
} from '../services/semilla';
import {
  calcularCostoProducto,
  formatearBs,
  formatearMargen,
  formatearNumero,
} from '../utils/formato';

export function Admin() {
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const insumosMap = Object.fromEntries(INSUMOS_INICIALES.map((i) => [i.id, i]));

  const manejarInicializar = async () => {
    if (modoRespaldoLocal) {
      setMensaje('Modo respaldo local: el catálogo oficial ya está cargado en memoria.');
      return;
    }
    setOcupado(true);
    setMensaje('');
    try {
      const creado = await inicializarDatosSiVacio();
      setMensaje(
        creado
          ? 'Paquete oficial cargado en Firestore (5 productos, 13 insumos, historial y mermas).'
          : 'Los datos ya estaban inicializados en Firestore.',
      );
    } catch (err) {
      setMensaje(`Error al inicializar: ${err.message}`);
    } finally {
      setOcupado(false);
    }
  };

  const manejarReiniciarDemo = async () => {
    const confirmado = window.confirm(
      '¿Reiniciar la demo al estado inicial oficial? Se eliminarán los pedidos en vivo, precios históricos nuevos y recomendaciones de IA.',
    );
    if (!confirmado) return;
    if (modoRespaldoLocal) {
      setMensaje('Demo reiniciada en modo respaldo local.');
      return;
    }
    setOcupado(true);
    setMensaje('');
    try {
      await reiniciarDemoCompleta();
      setMensaje('Demo reiniciada al paquete oficial (carne a 48.00 Bs/kg, stock inicial).');
    } catch (err) {
      setMensaje(`Error al reiniciar: ${err.message}`);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Layout titulo="Administración">
      {modoRespaldoLocal && (
        <div className="alerta-ambar" role="status">
          <strong>Modo respaldo local:</strong> faltan las variables{' '}
          <code>VITE_FIREBASE_*</code> en el entorno. Mostrando el catálogo oficial y
          el inventario inicial sin conexión a Firestore.
        </div>
      )}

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

      {mensaje && <div className="alerta-verde">{mensaje}</div>}

      <section className="tarjeta">
        <h2>Menú Oficial (5 productos)</h2>
        <div className="tabla-wrap">
          <table className="tabla">
            <thead>
              <tr>
                <th>ID</th>
                <th>Producto</th>
                <th>Estación</th>
                <th>Precio Venta</th>
                <th>Costo Base</th>
                <th>Margen Bruto</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTOS_INICIALES.map((p) => {
                const costo = calcularCostoProducto(p, insumosMap);
                return (
                  <tr key={p.id}>
                    <td><code>{p.id}</code></td>
                    <td>{p.nombre}</td>
                    <td>{p.estacion}</td>
                    <td>{formatearBs(p.precio)}</td>
                    <td>{formatearBs(costo)}</td>
                    <td><strong>{formatearMargen(p.precio, costo)}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tarjeta">
        <h2>Inventario Inicial Oficial (13 insumos)</h2>
        <div className="tabla-wrap">
          <table className="tabla">
            <thead>
              <tr>
                <th>ID</th>
                <th>Insumo</th>
                <th>Proveedor</th>
                <th>Stock Inicial</th>
                <th>Mínimo</th>
                <th>Costo Unit.</th>
              </tr>
            </thead>
            <tbody>
              {INSUMOS_INICIALES.map((i) => (
                <tr key={i.id}>
                  <td><code>{i.id}</code></td>
                  <td>{i.nombre}</td>
                  <td>{i.proveedor}</td>
                  <td>{formatearNumero(i.stock)} {i.unidad}</td>
                  <td>{formatearNumero(i.stockMinimo)} {i.unidad}</td>
                  <td>{i.costoUnitario.toFixed(4)} Bs/{i.unidad}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  );
}
