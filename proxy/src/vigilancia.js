// Leer muchos pools de un tirón.
//
// Dos usos, un mismo camino: la lista de entrada de la app (qué mirar hoy) y la
// revisión en segundo plano (cómo están los que vigilo).
//
// Para qué. La app tiene que poder preguntar "¿cómo están estos veinte pools?"
// en UNA llamada, desde un trabajo que corre cada media hora. Si eso fueran tres
// llamadas por pool, veinte pools serían sesenta llamadas, y la API pública
// corta con 429 a la décima seguida. Un trabajo que se corta a la mitad avisaría
// de unos pools y callaría de otros, que es peor que no avisar.
//
// Qué se mira y qué no. Todo lo que sale de /pools/multi —la reserva, quién está
// vendiendo, si el pool se apagó, la edad— se mira, porque viene en esa única
// llamada. Los eventos de liquidez y la concentración NO: cada uno es una
// llamada por pool. No se omiten en silencio: cada pool devuelve su lista de
// faltantes diciendo que en el lote no se miraron, y la pantalla de detalle
// —que lee un pool solo— sí los mira.
//
// La app es la que decide si avisar. Este módulo no sabe qué viste la última
// vez, y no debería: guardar eso por billetera sería guardar el historial de
// quién vigila qué, y para avisar no hace falta.

import * as cg from "./cg.js";
import { lecturaDeSalida } from "./exit.js";

/** Lo que el lote no mira, por pool. Dicho, no escondido. */
const FALTAN_EN_LOTE = { unavailable: "no_en_lote" };

/**
 * Reduce un pool ya traído a lo que la lista necesita: el nivel y QUÉ hallazgos
 * hay, sin los números de cada uno.
 *
 * Sin los números a propósito. La app solo necesita el nivel y los ids para
 * pintar la lista y para decidir si avisa; el detalle lo pide aparte cuando la
 * persona abre el pool. Así veinte pools siguen siendo una respuesta pequeña,
 * que es lo que necesita un trabajo en segundo plano.
 */
function breve(pool, posicionUsd) {
  const lectura = lecturaDeSalida(pool, {
    posicionUsd,
    eventos: FALTAN_EN_LOTE,
    holders: FALTAN_EN_LOTE,
  });
  return {
    pool: lectura.pool,
    nivel: lectura.nivel,
    medidoEn: lectura.medidoEn,
    hallazgos: lectura.hallazgos.map((h) => ({ id: h.id, level: h.level })),
    faltantes: lectura.faltantes.map((f) => ({ id: f.id, razon: f.razon })),
  };
}

/**
 * El estado de pools concretos, por dirección.
 *
 * @param {string} red
 * @param {string[]} pools direcciones de pool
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
      return {
        pool: { address: direccion },
        nivel: "atencion",
        noEncontrado: true,
        hallazgos: [],
        faltantes: [],
      };
    }
    return breve(pool, posicionUsd);
  });

  return { pools: lecturas, medidoEn: new Date().toISOString() };
}

/** De dónde puede salir la lista de entrada. */
export const FUENTES_DE_LISTA = new Set(["trending", "nuevos"]);

/**
 * Qué mirar hoy, con su nivel de salida ya calculado.
 *
 * Por qué existe aparte de la semilla. La semilla está congelada a propósito: el
 * poller necesita los mismos pools cada ronda para tener historia con la que
 * comparar. Pero una semilla de hace días es una lista de pools que ya murieron,
 * y una app donde todas las filas están en alarma no deja nada que decidir. Esto
 * se consulta en vivo.
 *
 * Y sale de UNA llamada. Los pools en tendencia vienen con los mismos atributos
 * que /pools/multi —reserva, transacciones, fecha de creación—, así que de esa
 * misma respuesta sale la lista y el nivel de cada pool, sin una segunda vuelta.
 */
export async function listaDeHoy(red, { fuente = "trending", posicionUsd = null } = {}) {
  const pools =
    fuente === "nuevos"
      ? await cg.newPools(red)
      : await cg.trendingPools(red, { duration: "6h" });

  return {
    fuente,
    pools: pools.map((p) => breve(p, posicionUsd)),
    medidoEn: new Date().toISOString(),
  };
}
