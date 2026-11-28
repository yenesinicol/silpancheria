import { getGenerativeModel, Schema } from 'firebase/ai';
import { doc, setDoc } from 'firebase/firestore';
import { ai, db, modoRespaldoLocal } from '../firebase';
import { calcularConsumoInsumos, redondearMitadArriba } from '../utils/formato';

/**
 * Calcula el consumo promedio diario estimado usando el historial registrado
 * (ventas históricas + pedidos no cancelados del turno).
 */
export function calcularConsumoObservado(pedidos, productosMap) {
  const activos = pedidos.filter((p) => p.estadoGeneral !== 'Cancelado');
  const consumoTotal = {};
  for (const p of activos) {
    const c = p.consumo || calcularConsumoInsumos(p.items || [], Boolean(p.paraLlevar), productosMap);
    for (const [insId, cant] of Object.entries(c)) {
      consumoTotal[insId] = (consumoTotal[insId] || 0) + Number(cant);
    }
  }
  // Historial cubre 2 jornadas observadas (ayer histórico + turno actual si hay pedidos en vivo)
  const hayVivo = activos.some((p) => !p.esHistorico);
  const diasObservados = hayVivo ? 2 : 1;
  return { consumoTotal, diasObservados };
}

/**
 * Regla tradicional determinista:
 * "Si stock < stockMinimo, comprar exactamente lo que falta hasta el stockMinimo."
 */
export function calcularReglaTradicional(insumos, consumoTotal, diasObservados) {
  return insumos
    .filter((i) => Number(i.stock) < Number(i.stockMinimo))
    .map((i) => {
      const cantidad = Math.max(0, Number(i.stockMinimo) - Number(i.stock));
      const costoEstimado = cantidad * Number(i.costoUnitario);
      const consumoDiario = (consumoTotal[i.id] || 0) / Math.max(1, diasObservados);
      const stockPost = Number(i.stock) + cantidad;
      const diasCobertura = consumoDiario > 0 ? stockPost / consumoDiario : null;
      return {
        insId: i.id,
        nombre: i.nombre,
        unidad: i.unidad,
        cantidad,
        costoEstimado,
        diasCobertura,
        cuando: 'Inmediato (bajo mínimo)',
        justificacion: 'Regla fija: reponer hasta alcanzar el stock mínimo configurado.',
      };
    });
}

/**
 * Fallback local cuando no hay conexión a internet o falla Firebase AI Logic.
 * Rotulado explícitamente como "Estimación sin IA".
 */
export function calcularEstimacionSinIA(insumos, pedidos, productosMap) {
  const { consumoTotal, diasObservados } = calcularConsumoObservado(pedidos, productosMap);
  const recomendaciones = insumos
    .map((i) => {
      const consumoDiario = (consumoTotal[i.id] || 0) / Math.max(1, diasObservados);
      const objetivo3Dias = Math.max(Number(i.stockMinimo), consumoDiario * 3);
      const faltante = Math.max(0, objetivo3Dias - Number(i.stock));
      if (faltante <= 0 && Number(i.stock) >= Number(i.stockMinimo)) return null;
      const cantidad = Math.ceil(Math.max(faltante, Number(i.stockMinimo) - Number(i.stock)));
      const stockPost = Number(i.stock) + cantidad;
      const diasCobertura = consumoDiario > 0 ? stockPost / consumoDiario : null;
      return {
        insId: i.id,
        cantidad,
        cuando: Number(i.stock) < Number(i.stockMinimo) ? 'Hoy (prioritario)' : 'Próximo turno',
        costoEstimado: cantidad * Number(i.costoUnitario),
        diasCobertura,
        justificacion:
          'Estimación sin IA (cálculo determinista local para cubrir hasta 3 días de consumo observado o el mínimo).',
      };
    })
    .filter(Boolean);

  return {
    origen: 'Estimación sin IA',
    resumen:
      'Estimación sin IA generada localmente por falta de conexión o indisponibilidad del servicio Gemini. El historial disponible es muy pequeño (muestra reducida), por lo que las coberturas son referenciales.',
    limitacionDeclarada:
      'Historial muy pequeño (solo ventas recientes registradas); no se inventan ventas.',
    recomendaciones,
  };
}

const esquemaIA = Schema.object({
  properties: {
    resumen: Schema.string(),
    limitacionDeclarada: Schema.string(),
    compras: Schema.array({
      items: Schema.object({
        properties: {
          insId: Schema.string(),
          cantidad: Schema.number(),
          cuando: Schema.string(),
          justificacion: Schema.string(),
        },
        required: ['insId', 'cantidad', 'cuando', 'justificacion'],
      }),
    }),
  },
  required: ['resumen', 'limitacionDeclarada', 'compras'],
});

function validarRespuestaIA(data, insumosMap) {
  if (!data || typeof data.resumen !== 'string' || !Array.isArray(data.compras)) {
    throw new Error('La respuesta de Gemini no tiene el formato JSON esperado.');
  }
  const vistos = new Set();
  const validas = [];
  for (const c of data.compras) {
    const ins = insumosMap[c.insId];
    if (!ins || vistos.has(c.insId)) continue;
    const cant = Number(c.cantidad);
    if (!Number.isFinite(cant) || cant < 0 || cant > ins.stockMinimo * 20) continue;
    vistos.add(c.insId);
    validas.push({
      insId: c.insId,
      cantidad: redondearMitadArriba(cant, 2),
      cuando: String(c.cuando || 'Hoy'),
      justificacion: String(c.justificacion || 'Recomendado según demanda y stock.'),
    });
  }
  return {
    resumen: data.resumen,
    limitacionDeclarada:
      data.limitacionDeclarada ||
      'El historial de ventas es muy pequeño; no se inventaron ventas adicionales.',
    compras: validas,
  };
}

/**
 * Solicita recomendación a Firebase AI Logic (Gemini Developer API).
 * Si no hay internet o falla la API, devuelve fallback "Estimación sin IA".
 */
export async function solicitarRecomendacionIA({
  insumos,
  productos,
  pedidos,
  preciosHistoricos,
}) {
  const productosMap = Object.fromEntries(productos.map((p) => [p.id, p]));
  const insumosMap = Object.fromEntries(insumos.map((i) => [i.id, i]));
  const { consumoTotal, diasObservados } = calcularConsumoObservado(pedidos, productosMap);

  if (!navigator.onLine || modoRespaldoLocal || !ai) {
    const fallback = calcularEstimacionSinIA(insumos, pedidos, productosMap);
    return {
      ...fallback,
      motivoFallback: !navigator.onLine
        ? 'Sin conexión a internet'
        : 'Modo respaldo local o Firebase AI Logic no configurado',
    };
  }

  try {
    const model = getGenerativeModel(ai, {
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: esquemaIA,
      },
    });

    const payload = {
      negocio: 'Silpanchería El Valle (Cochabamba)',
      reglaImportante:
        'El historial es muy pequeño. Declara esa limitación explícitamente y NO inventes ventas. Usa la unidad exacta de cada insumo (g, ml o unid).',
      inventarioActual: insumos.map((i) => ({
        insId: i.id,
        nombre: i.nombre,
        unidad: i.unidad,
        stock: i.stock,
        stockMinimo: i.stockMinimo,
        costoUnitarioBs: i.costoUnitario,
        proveedor: i.proveedor,
      })),
      consumoObservadoEnPedidos: consumoTotal,
      pedidosRegistrados: pedidos
        .filter((p) => p.estadoGeneral !== 'Cancelado')
        .map((p) => ({
          codigo: p.codigo,
          esHistorico: Boolean(p.esHistorico),
          paraLlevar: Boolean(p.paraLlevar),
          items: p.items,
        })),
      variacionPrecios: preciosHistoricos,
    };

    const prompt = `Eres un asistente de compras para Silpanchería El Valle. Analiza existencias, stock mínimo, consumo observado y variación de precios (por ejemplo alzas recientes). Recomienda cuánto y cuándo comprar para cada insumo necesario con justificación clara. Declara como limitación que el historial de ventas es muy pequeño y no inventes ventas.\n\nDatos:\n${JSON.stringify(payload)}`;

    const resultado = await model.generateContent(prompt);
    const texto = resultado.response.text();
    const parsed = validarRespuestaIA(JSON.parse(texto), insumosMap);

    const recomendaciones = parsed.compras.map((c) => {
      const ins = insumosMap[c.insId];
      const consumoDiario = (consumoTotal[c.insId] || 0) / Math.max(1, diasObservados);
      const stockPost = Number(ins.stock) + c.cantidad;
      const diasCobertura = consumoDiario > 0 ? stockPost / consumoDiario : null;
      return {
        ...c,
        costoEstimado: c.cantidad * Number(ins.costoUnitario),
        diasCobertura,
      };
    });

    return {
      origen: 'Gemini (Firebase AI Logic)',
      resumen: parsed.resumen,
      limitacionDeclarada: parsed.limitacionDeclarada,
      recomendaciones,
    };
  } catch (err) {
    const fallback = calcularEstimacionSinIA(insumos, pedidos, productosMap);
    return {
      ...fallback,
      motivoFallback: err?.message || 'Error al consultar Gemini',
    };
  }
}

export async function guardarDecisionIA({
  decision,
  origen,
  resumen,
  recomendaciones,
  usuario,
  onLocalCommit,
}) {
  const id = `REC-${Date.now()}`;
  const registro = {
    id,
    fechaHora: Date.now(),
    origen,
    decision, // 'aprobada' | 'editada' | 'rechazada'
    resumen,
    recomendaciones,
    adminUid: usuario?.uid || 'local',
  };

  if (modoRespaldoLocal || !db) {
    onLocalCommit?.({ tipo: 'GUARDAR_DECISION_IA', registro });
    return registro;
  }

  await setDoc(doc(db, 'recomendacionesIA', id), registro);
  return registro;
}
