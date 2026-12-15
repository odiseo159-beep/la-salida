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
// llamada. Los eventos de liquidez y la concentración son una llamada POR POOL:
// con llave se piden en una segunda pasada, con un tope y con un plazo. Lo que
// no alcance no se omite en silencio: cada pool devuelve su lista de faltantes,
// y la pantalla de detalle —que lee un pool solo— sí lo mira.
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

/**
 * Cuántos pools del lote piden su concentración.
 *
 * Antes era cero, con el argumento de que sin historia no puede decir "cambió".
 * Pero la lista decía "sin señales" de un pool que al abrirlo estaba en
 * atención, y eso es peor que gastar las llamadas. Alcanza para el lote más
 * grande, y CoinGecko se consulta una vez cada 15 minutos por token.
 */
const HOLDERS_MAXIMOS = Number(process.env.HOLDERS_MAXIMOS_EN_LOTE || 50);

/**
 * Cuánto puede hacer esperar a la lista una señal por pool. Pasado el plazo se
 * manda lo que haya y se dice que faltó; la llamada sigue y deja la respuesta en
 * memoria para la próxima vez.
 */
const PLAZO_MS = 6000;

function conPlazo(promesa) {
  let reloj;
  const tarde = new Promise((listo) => {
    reloj = setTimeout(() => listo({ unavailable: "no_respondio" }), PLAZO_MS);
  });
  return Promise.race([promesa.catch(() => ({ unavailable: "no_respondio" })), tarde]).finally(() =>
    clearTimeout(reloj),
  );
}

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
function breve(pool, posicionUsd, eventos = null, holders = null) {
  const lectura = lecturaDeSalida(pool, {
    posicionUsd,
    eventos:
      eventos ??
      (DEX_CON_EVENTOS.has(pool.dex ?? "") ? FALTAN_EN_LOTE : DEX_SIN_EVENTOS),
    holders: holders ?? FALTAN_EN_LOTE,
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
    pools: await conLlave(red, lecturas, porDireccion, posicionUsd),
    medidoEn: new Date().toISOString(),
  };
}

/**
 * Vuelve a leer los pools con lo que da la llave: la concentración de todos y
 * los eventos de liquidez de los que más lo merecen.
 *
 * Dos pasadas y no una porque para elegir hay que saber el nivel, y para saber
 * el nivel hay que leer. La segunda pasada no vuelve a pedir el pool: reusa el
 * que ya se trajo.
 *
 * Sin llave no hace nada, y el faltante que ya trae cada pool lo dice.
 */
async function conLlave(red, lecturas, porDireccion, posicionUsd) {
  if (!cg.hasKey) return lecturas;

  // Los que ya estan gritando primero: si vigilas veinte pools y tres estan en
  // alarma, es en esos tres donde "retiraron liquidez" cambia tu decision.
  const porGravedad = lecturas
    .filter((l) => porDireccion.has(l.pool?.address))
    .sort((a, b) => (GRAVEDAD[b.nivel] ?? 0) - (GRAVEDAD[a.nivel] ?? 0))
    .map((l) => porDireccion.get(l.pool.address));
  const pidenEventos = new Set(
    porGravedad.filter((p) => DEX_CON_EVENTOS.has(p.dex ?? "")).slice(0, Math.max(0, EVENTOS_MAXIMOS)),
  );
  const pidenHolders = new Set(
    porGravedad.filter((p) => p.baseToken).slice(0, Math.max(0, HOLDERS_MAXIMOS)),
  );

  const desde = Date.now() - 24 * 3600 * 1000;
  const nuevas = new Map();
  await Promise.all(
    porGravedad.map(async (pool) => {
      const [eventos, holders] = await Promise.all([
        pidenEventos.has(pool) ? conPlazo(cg.liquidityEvents(red, pool.poolAddress, { desde })) : null,
        pidenHolders.has(pool) ? conPlazo(cg.mayoresBilleteras(red, pool.baseToken, pool.poolAddress)) : null,
      ]);
      nuevas.set(pool.poolAddress, breve(pool, posicionUsd, eventos, holders));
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
    pools: await conLlave(red, lecturas, porDireccion, posicionUsd),
    medidoEn: new Date().toISOString(),
  };
}
