import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CONFIGURACION_INICIAL,
  INSUMOS_INICIALES,
  MERMAS_INICIALES,
  PRECIOS_HISTORICOS_INICIALES,
  PRODUCTOS_INICIALES,
  VENTAS_HISTORICAS_INICIALES,
} from '../data/datosIniciales';
import { db, modoRespaldoLocal } from '../firebase';
import { inicializarDatosSiVacio } from '../services/semilla';
import { ESTADOS } from '../utils/estados';
import { useAuth } from './useAuth';

const DatosContext = createContext(null);

function clonarIniciales() {
  return {
    productos: PRODUCTOS_INICIALES.map((p) => ({ ...p, receta: { ...p.receta } })),
    insumos: INSUMOS_INICIALES.map((i) => ({ ...i })),
    pedidos: VENTAS_HISTORICAS_INICIALES.map((p) => ({
      ...p,
      items: p.items.map((it) => ({ ...it })),
    })),
    preciosHistoricos: PRECIOS_HISTORICOS_INICIALES.map((ph) => ({ ...ph })),
    mermas: MERMAS_INICIALES.map((m) => ({ ...m })),
    configuracion: { ...CONFIGURACION_INICIAL },
    recomendacionesIA: [],
  };
}

export function DatosProvider({ children }) {
  const { usuario, rol } = useAuth();
  const [estadoLocal, setEstadoLocal] = useState(() => clonarIniciales());
  const [remoto, setRemoto] = useState({
    productos: [],
    insumos: [],
    pedidos: [],
    preciosHistoricos: [],
    mermas: [],
    configuracion: null,
    recomendacionesIA: [],
    usuarios: [],
  });
  const [cargandoDatos, setCargandoDatos] = useState(false);
  const [hayCambiosPendientes, setHayCambiosPendientes] = useState(false);
  const [errorDatos, setErrorDatos] = useState('');
  const [usandoRespaldoTemporal, setUsandoRespaldoTemporal] = useState(false);

  const autoSeedIntentadoRef = useRef(false);
  const pendientesPorFuenteRef = useRef({});

  const actualizarPendientes = useCallback((clave, pendiente) => {
    pendientesPorFuenteRef.current[clave] = Boolean(pendiente);
    const alguno = Object.values(pendientesPorFuenteRef.current).some(Boolean);
    setHayCambiosPendientes(alguno);
  }, []);

  useEffect(() => {
    if (modoRespaldoLocal || !db || !usuario || !rol) {
      setCargandoDatos(false);
      setHayCambiosPendientes(false);
      return;
    }

    setCargandoDatos(true);
    setErrorDatos('');
    pendientesPorFuenteRef.current = {};

    const unsubs = [];

    const registrarError = (err) => {
      if (err?.message) {
        setErrorDatos(err.message);
      }
      setCargandoDatos(false);
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'productos'), orderBy('orden', 'asc')),
        { includeMetadataChanges: true },
        async (snap) => {
          actualizarPendientes('productos', snap.metadata.hasPendingWrites);
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

          if (docs.length === 0 && rol === 'admin' && !autoSeedIntentadoRef.current) {
            autoSeedIntentadoRef.current = true;
            try {
              await inicializarDatosSiVacio();
            } catch (err) {
              setErrorDatos(err?.message || 'No se pudo inicializar el paquete oficial.');
            }
          }

          setUsandoRespaldoTemporal(docs.length === 0);
          setRemoto((prev) => ({ ...prev, productos: docs }));
          setCargandoDatos(false);
        },
        registrarError,
      ),
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'insumos'),
        { includeMetadataChanges: true },
        (snap) => {
          actualizarPendientes('insumos', snap.metadata.hasPendingWrites);
          const docs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.id).localeCompare(String(b.id)));
          setRemoto((prev) => ({ ...prev, insumos: docs }));
        },
        registrarError,
      ),
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'pedidos'),
        { includeMetadataChanges: true },
        (snap) => {
          actualizarPendientes('pedidos', snap.metadata.hasPendingWrites);
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setRemoto((prev) => ({ ...prev, pedidos: docs }));
        },
        registrarError,
      ),
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'preciosHistoricos'),
        { includeMetadataChanges: true },
        (snap) => {
          actualizarPendientes('preciosHistoricos', snap.metadata.hasPendingWrites);
          const docs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
          setRemoto((prev) => ({ ...prev, preciosHistoricos: docs }));
        },
        registrarError,
      ),
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'mermas'),
        { includeMetadataChanges: true },
        (snap) => {
          actualizarPendientes('mermas', snap.metadata.hasPendingWrites);
          const docs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.id || '').localeCompare(String(a.id || '')));
          setRemoto((prev) => ({ ...prev, mermas: docs }));
        },
        registrarError,
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'configuracion', 'general'),
        { includeMetadataChanges: true },
        (snap) => {
          actualizarPendientes('configuracion', snap.metadata.hasPendingWrites);
          setRemoto((prev) => ({
            ...prev,
            configuracion: snap.exists() ? snap.data() : null,
          }));
        },
        registrarError,
      ),
    );

    if (rol === 'admin') {
      unsubs.push(
        onSnapshot(
          collection(db, 'recomendacionesIA'),
          { includeMetadataChanges: true },
          (snap) => {
            actualizarPendientes('recomendacionesIA', snap.metadata.hasPendingWrites);
            const docs = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => Number(b.fechaHora || 0) - Number(a.fechaHora || 0));
            setRemoto((prev) => ({ ...prev, recomendacionesIA: docs }));
          },
          registrarError,
        ),
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'usuarios'),
          (snap) => {
            const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setRemoto((prev) => ({ ...prev, usuarios: docs }));
          },
          () => {
            // Ignorar si aún no aplica permiso
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [usuario, rol, actualizarPendientes]);

  const onLocalCommit = useCallback((accion) => {
    setEstadoLocal((prev) => {
      switch (accion.tipo) {
        case 'CREAR_PEDIDO': {
          const insumos = prev.insumos.map((ins) => {
            const desc = accion.consumo[ins.id] || 0;
            return desc > 0
              ? { ...ins, stock: Math.max(0, Number(ins.stock) - desc) }
              : ins;
          });
          return {
            ...prev,
            insumos,
            pedidos: [...prev.pedidos, accion.pedido],
          };
        }
        case 'CANCELAR_PEDIDO': {
          const insumos = prev.insumos.map((ins) => {
            const rep = accion.consumo[ins.id] || 0;
            return rep > 0 ? { ...ins, stock: Number(ins.stock) + rep } : ins;
          });
          const pedidos = prev.pedidos.map((p) =>
            p.id === accion.pedidoId
              ? {
                  ...p,
                  estadoGeneral: ESTADOS.CANCELADO,
                  canceladoEn: accion.ahora,
                }
              : p,
          );
          return { ...prev, insumos, pedidos };
        }
        case 'ACTUALIZAR_ESTACION': {
          const pedidos = prev.pedidos.map((p) => {
            if (p.id !== accion.pedidoId) return p;
            const nuevosEstados = {
              ...(p.estados || {}),
              [accion.estacion]: accion.nuevoEstado,
            };
            const actualizado = {
              ...p,
              estados: nuevosEstados,
              estadoGeneral: accion.nuevoGeneral,
            };
            if (
              accion.nuevoEstado === ESTADOS.EN_PREPARACION &&
              !p[`${accion.estacion}InicioEn`]
            ) {
              actualizado[`${accion.estacion}InicioEn`] = accion.ahora;
            }
            if (accion.nuevoEstado === ESTADOS.LISTO) {
              actualizado[`${accion.estacion}ListoEn`] = accion.ahora;
            } else {
              actualizado[`${accion.estacion}ListoEn`] = null;
            }
            return actualizado;
          });
          return { ...prev, pedidos };
        }
        case 'ENTREGAR_PEDIDO': {
          const pedidos = prev.pedidos.map((p) =>
            p.id === accion.pedidoId
              ? {
                  ...p,
                  estadoGeneral: ESTADOS.ENTREGADO,
                  entregadoEn: accion.ahora,
                }
              : p,
          );
          return { ...prev, pedidos };
        }
        case 'ACTUALIZAR_PRECIO_INSUMO': {
          const insumos = prev.insumos.map((i) =>
            i.id === accion.insId ? { ...i, costoUnitario: accion.costo } : i,
          );
          return {
            ...prev,
            insumos,
            preciosHistoricos: [accion.registroPH, ...prev.preciosHistoricos],
          };
        }
        case 'ACTUALIZAR_PRECIO_PRODUCTO': {
          const productos = prev.productos.map((p) =>
            p.id === accion.productoId ? { ...p, precio: accion.precio } : p,
          );
          return { ...prev, productos };
        }
        case 'REGISTRAR_MERMA': {
          const insumos = prev.insumos.map((i) =>
            i.id === accion.merma.insId
              ? {
                  ...i,
                  stock: Math.max(0, Number(i.stock) - Number(accion.merma.cantidad)),
                }
              : i,
          );
          return {
            ...prev,
            insumos,
            mermas: [accion.merma, ...prev.mermas],
          };
        }
        case 'ACTUALIZAR_CONFIG': {
          return {
            ...prev,
            configuracion: { ...prev.configuracion, ...accion.config },
          };
        }
        case 'GUARDAR_DECISION_IA': {
          return {
            ...prev,
            recomendacionesIA: [accion.registro, ...prev.recomendacionesIA],
          };
        }
        case 'REINICIAR_DEMO': {
          return clonarIniciales();
        }
        default:
          return prev;
      }
    });
  }, []);

  const valor = useMemo(() => {
    const usarLocal = modoRespaldoLocal;
    const productos = usarLocal
      ? estadoLocal.productos
      : remoto.productos.length > 0
        ? remoto.productos
        : PRODUCTOS_INICIALES;
    const insumos = usarLocal
      ? estadoLocal.insumos
      : remoto.insumos.length > 0
        ? remoto.insumos
        : INSUMOS_INICIALES;
    const pedidos = usarLocal
      ? estadoLocal.pedidos
      : remoto.pedidos.length > 0
        ? remoto.pedidos
        : VENTAS_HISTORICAS_INICIALES;
    const preciosHistoricos = usarLocal
      ? estadoLocal.preciosHistoricos
      : remoto.preciosHistoricos.length > 0
        ? remoto.preciosHistoricos
        : PRECIOS_HISTORICOS_INICIALES;
    const mermas = usarLocal
      ? estadoLocal.mermas
      : remoto.mermas.length > 0
        ? remoto.mermas
        : MERMAS_INICIALES;
    const configuracion = usarLocal
      ? estadoLocal.configuracion
      : remoto.configuracion || CONFIGURACION_INICIAL;
    const recomendacionesIA = usarLocal
      ? estadoLocal.recomendacionesIA
      : remoto.recomendacionesIA;
    const usuarios = usarLocal ? [] : remoto.usuarios;

    const productosMap = Object.fromEntries(productos.map((p) => [p.id, p]));
    const insumosMap = Object.fromEntries(insumos.map((i) => [i.id, i]));

    return {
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
      cargandoDatos,
      hayCambiosPendientes,
      errorDatos,
      usandoRespaldoTemporal: !usarLocal && usandoRespaldoTemporal,
      onLocalCommit,
    };
  }, [
    estadoLocal,
    remoto,
    cargandoDatos,
    hayCambiosPendientes,
    errorDatos,
    usandoRespaldoTemporal,
    onLocalCommit,
  ]);

  return <DatosContext.Provider value={valor}>{children}</DatosContext.Provider>;
}

export function useDatosNegocio() {
  const ctx = useContext(DatosContext);
  if (!ctx) {
    throw new Error('useDatosNegocio debe usarse dentro de DatosProvider');
  }
  return ctx;
}
