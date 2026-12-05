// La vigilancia: leer muchos pools de un tirón.
//
// Para qué. La app tiene que poder preguntar "¿cómo están los pools que
// vigilo?" en UNA llamada, desde un trabajo en segundo plano que corre cada
// media hora. Si eso fueran tres llamadas por pool, veinte pools serían sesenta
// llamadas, y la API pública corta con 429 a la décima seguida.
//
// Qué se mira y qué no. Todo lo que sale de /pools/multi —la reserva, quién
// está vendiendo, si el pool se apagó, la edad— se mira, porque viene en esa
// única llamada. Los eventos de liquidez y la concentración NO: cada uno es una
// llamada por pool. No se omiten en silencio: cada pool devuelve su lista de
// faltantes diciendo que en el lote no se miraron, y la pantalla de detalle
// —que lee un pool solo— sí los mira.
//
// La app es la que decide si avisar. Este endpoint no sabe qué viste la última
// vez, y no debería: guardar eso por billetera sería guardar el historial de
// quién mira qué, y para avisar no hace falta.

import * as cg from "./cg.js";
import { lecturaDeSalida } from "./exit.js";

/** Lo que el lote no mira, por pool. Dicho, no escondido. */
const FALTAN_EN_LOTE = { unavailable: "no_en_lote" };

/**
 * Lee de un tirón el estado de varios pools.
 *
 * @param {string} red
 * @param {string[]} pools direcciones de pool
 * @param {{posicionUsd?: number|null}} opciones
 */
export async function vigilar(red, pools, { posicionUsd = null } = {}) {
  const unicos = [...new Set(pools)];
  const crudos = await cg.poolsMulti(red, unicos);
  const porDireccion = new Map(crudos.map((p) => [p.poolAddress, p]));

  const lecturas = unicos.map((direccion) => {
    const pool = porDireccion.get(direccion);
    if (!pool) {
      // Un pool que la fuente ya no devuelve es una señal, no un hueco: lo más
      // probable es que se haya quedado sin liquidez. Se dice así.
      return { pool: { address: direccion }, nivel: "atencion", noEncontrado: true, hallazgos: [], faltantes: [] };
    }
    const lectura = lecturaDeSalida(pool, {
      posicionUsd,
      eventos: FALTAN_EN_LOTE,
      holders: FALTAN_EN_LOTE,
    });
    // En el lote no mandamos los `datos` de cada hallazgo: la app solo necesita
    // saber el nivel y qué hallazgos hay para decidir si avisa, y el detalle lo
    // pide aparte cuando la persona abre el pool. Así la respuesta de veinte
    // pools sigue siendo pequeña.
    return {
      pool: lectura.pool,
      nivel: lectura.nivel,
      medidoEn: lectura.medidoEn,
      hallazgos: lectura.hallazgos.map((h) => ({ id: h.id, level: h.level })),
      faltantes: lectura.faltantes.map((f) => ({ id: f.id, razon: f.razon })),
    };
  });

  return { pools: lecturas, medidoEn: new Date().toISOString() };
}
