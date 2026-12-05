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
import { DEX_CON_EVENTOS, lecturaDeSalida } from "./exit.js";

/** Lo que el lote no mira, por pool. Dicho, no escondido. */
const FALTAN_EN_LOTE = { unavailable: "no_en_lote" };

/** Lo que ya sabemos sin preguntar: ese DEX no tiene eventos de liquidez. */
const DEX_SIN_EVENTOS = { unavailable: "dex_no_cubierto" };

/**
 * Cuantos pools del lote pueden pedir sus eventos de liquidez.
 *
 * Por que hay un tope. Los eventos son una llamada POR POOL: veinte pools
 * vigilados serian veinte llamadas extra cada media hora. El limite exacto
 * depende del plan y CoinGecko no lo publica en la documentacion —esta en su
 * pagina de precios—, asi que el tope es conservador y configurable.
 *
 * Por que vale la pena pagarlas. Sin esto la alerta nunca podria decir
 * "retiraron liquidez", que es la evidencia mas dura que tiene el producto:
 * viene con el hash de la transaccion y con la billetera que retiro.
 */
const EVENTOS_MAXIMOS = Number(process.env.EVENTOS_MAXIMOS_EN_LOTE || 10);

/** Orden de gravedad, para gastar las llamadas donde importan. */
const GRAVEDAD = { alarma: 2, atencion: 1, info: 0 };

/**
 * Reduce un pool ya traído a lo que la lista necesita: el nivel y QUÉ hallazgos
 * hay, sin los números de cada uno.
 *
 * Sin los números a propósito. La app solo necesita el nivel y los ids para
 * pintar la lista y para decidir si avisa; el detalle lo pide aparte cuando la
 * persona abre el pool. Así veinte pools siguen siendo una respuesta pequeña,
 * que es lo que necesita un trabajo en segundo plano.
 */
function breve(pool, posicionUsd, eventos = null) {
  const lectura = lecturaDeSalida(pool, {
    posicionUsd,
    eventos:
      eventos ??
      (DEX_CON_EVENTOS.has(pool.dex ?? "") ? FALTAN_EN_LOTE : DEX_SIN_EVENTOS),
    // La concentracion se queda fuera del lote siempre. No es por ahorrar
    // llamadas: es que no tiene historia —top_holders solo da el valor de hoy—
    // asi que en una revision periodica no puede decir "cambio", que es lo
    // unico que justificaria despertar a alguien. Se mira al abrir el pool.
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

  return {
    pools: await conEventos(red, lecturas, porDireccion, posicionUsd),
    medidoEn: new Date().toISOString(),
  };
}

/**
 * Vuelve a leer, con sus eventos de liquidez, los pools que mas lo merecen.
 *
 * Dos pasadas y no una porque para elegir hay que saber el nivel, y para saber
 * el nivel hay que leer. La segunda pasada no vuelve a pedir el pool: reusa el
 * que ya se trajo y solo anade los eventos.
 *
 * Sin llave no hace nada: los eventos son de plan Analyst, y el faltante que ya
 * trae cada pool lo dice.
 */
async function conEventos(red, lecturas, porDireccion, posicionUsd) {
  if (!cg.hasKey || EVENTOS_MAXIMOS <= 0) return lecturas;

  const elegidos = lecturas
    .filter((l) => {
      const pool = porDireccion.get(l.pool?.address);
      return pool && DEX_CON_EVENTOS.has(pool.dex ?? "");
    })
    // Los que ya estan gritando primero: si vigilas veinte pools y tres estan
    // en alarma, es en esos tres donde "retiraron liquidez" cambia tu decision.
    .sort((a, b) => (GRAVEDAD[b.nivel] ?? 0) - (GRAVEDAD[a.nivel] ?? 0))
    .slice(0, EVENTOS_MAXIMOS);

  if (!elegidos.length) return lecturas;

  const desde = Date.now() - 24 * 3600 * 1000;
  const nuevas = new Map();
  await Promise.all(
    elegidos.map(async (l) => {
      const direccion = l.pool.address;
      try {
        const eventos = await cg.liquidityEvents(red, direccion, { desde });
        nuevas.set(direccion, breve(porDireccion.get(direccion), posicionUsd, eventos));
      } catch {
        // Que falle un pool no debe tumbar la revision de los otros: se queda
        // con la lectura sin eventos, que ya dice que no los pudo mirar.
      }
    }),
  );

  return lecturas.map((l) => nuevas.get(l.pool?.address) ?? l);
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

  const porDireccion = new Map(pools.map((p) => [p.poolAddress, p]));
  const lecturas = pools.map((p) => breve(p, posicionUsd));
  return {
    fuente,
    pools: await conEventos(red, lecturas, porDireccion, posicionUsd),
    medidoEn: new Date().toISOString(),
  };
}
