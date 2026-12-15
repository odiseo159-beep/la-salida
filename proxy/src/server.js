// Proxy de KYWO.
//
// La llave de CoinGecko vive aquí y NUNCA en el APK: cualquier cosa empaquetada
// en un APK se puede extraer, y una llave filtrada deja el proyecto fuera.
//
// Esto no es un proxy genérico. No reenvía rutas arbitrarias de CoinGecko:
// expone solo las lecturas que la app necesita, ya calculadas. Así la llave no
// queda al frente de una API abierta a cualquiera que encuentre esta URL.

import { createServer } from "node:http";
import * as cg from "./cg.js";
import { codigoDeError } from "./errores.js";
import { lecturaDeSalida, top10De, UMBRALES } from "./exit.js";
import { FUENTES_DE_LISTA, listaDeHoy, vigilar } from "./vigilancia.js";
import { leerSemilla } from "./semilla.js";
import { arrancarPoller, fotosDe, historiaDe } from "./poller.js";
import * as watchlist from "./watchlist.js";
import { genesisDe, leerBilletera, SKR_MINT } from "./seeker.js";

const PORT = Number(process.env.PORT || 8787);
// Railway inyecta PORT y espera que se escuche en todas las interfaces.
const HOST = process.env.HOST || "0.0.0.0";

// Límite por IP. Este proxy queda público y es el que tiene la llave: sin un
// freno, cualquiera que encuentre la URL puede quemar la cuota del plan.
const LIMITE_POR_MINUTO = Number(process.env.LIMITE_POR_MINUTO || 60);
const golpes = new Map();

function dentroDelLimite(ip) {
  const ahora = Date.now();
  const ventana = Math.floor(ahora / 60_000);
  const actual = golpes.get(ip);
  if (!actual || actual.ventana !== ventana) {
    golpes.set(ip, { ventana, cuenta: 1 });
    // Limpieza barata: el mapa no debe crecer para siempre.
    if (golpes.size > 5_000) {
      for (const [k, v] of golpes) if (v.ventana !== ventana) golpes.delete(k);
    }
    return true;
  }
  actual.cuenta++;
  return actual.cuenta <= LIMITE_POR_MINUTO;
}

function ipDe(req) {
  const reenviada = req.headers["x-forwarded-for"];
  if (typeof reenviada === "string" && reenviada.length) {
    return reenviada.split(",")[0].trim();
  }
  return req.socket.remoteAddress ?? "desconocida";
}
const REDES = new Set(["solana"]);
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,64}$/;

const json = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
  });
  res.end(payload);
};

/**
 * La historia de un pool, o un `razon` si no hay.
 *
 * Va aquí y no dentro de `lecturaDeSalida` a propósito: esa función es pura y
 * sincrónica —se prueba sin red y sin disco— y la historia es un archivo. La
 * ruta la pega al final; el motor de hallazgos no se entera.
 *
 * El try/catch no es decorativo: si el disco falla o una línea del JSONL está
 * partida, la lectura del pool —que es lo que la persona vino a ver— tiene que
 * salir igual. La historia degrada a un `razon`, nunca tumba la respuesta.
 */
async function historiaDelPool(pool, holders = null) {
  try {
    return historiaDe(await fotosDe(pool.poolAddress), pool, { top10: top10De(holders) });
  } catch (err) {
    console.error(`[history] ${pool.poolAddress}: ${err.message}`);
    return { razon: "historia_ilegible", cuantas: 0, puntos: [], cambios: {} };
  }
}

const malaPeticion = (res, codigo, mensaje) =>
  json(res, 400, { error: mensaje, codigo: codigoDeError(codigo) });

/** Lee el cuerpo de un POST como JSON, con tope de tamaño. */
async function cuerpoJson(req, maximoBytes = 16_384) {
  const trozos = [];
  let total = 0;
  for await (const trozo of req) {
    total += trozo.length;
    if (total > maximoBytes) throw new Error("The body is too large.");
    trozos.push(trozo);
  }
  if (total === 0) return {};
  return JSON.parse(Buffer.concat(trozos).toString("utf8"));
}

function validarRed(valor) {
  const red = (valor || "solana").toLowerCase();
  return REDES.has(red) ? red : null;
}

function validarDireccion(valor) {
  return typeof valor === "string" && BASE58.test(valor) ? valor : null;
}

function validarTamano(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0 || n > 100_000_000) return NaN;
  return n;
}

// El mismo techo que la watchlist: no tiene sentido vigilar mas pools de los
// que se pueden firmar.
const MAXIMO_VIGILADOS = 50;

const rutas = {
  "GET /health": async (_url, res) => {
    json(res, 200, {
      ok: true,
      llaveAnalyst: cg.hasKey,
      fuenteDatos: cg.fuenteDatos,
      atribucion: cg.atribucion,
      // Sin llave la app sigue funcionando: la presión de venta, la reserva y la
      // edad del pool salen de la API pública. Lo que falta son los eventos de
      // liquidez y la concentración.
      sinLlaveFalta: cg.hasKey ? [] : ["liquidez_retirada", "concentracion"],
      umbrales: UMBRALES,
    });
  },

  "GET /v1/semilla": async (_url, res) => {
    json(res, 200, { pools: await leerSemilla(), atribucion: cg.atribucion });
  },

  "GET /v1/exit": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "red_no_soportada", "network is not supported. Today only: solana.");
    const direccion = validarDireccion(url.searchParams.get("pool"));
    if (!direccion) return malaPeticion(res, "pool_invalido", "pool must be a valid base58 address.");
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "tamano_invalido", "size must be a positive number in USD.");

    const pool = await cg.pool(red, direccion);
    if (!pool) return json(res, 404, { error: "We could not find that pool.", codigo: codigoDeError("pool_no_encontrado") });

    const [eventos, holders] = await Promise.all([
      cg.liquidityEvents(red, direccion, { desde: Date.now() - 24 * 3600 * 1000 }),
      pool.baseToken ? cg.mayoresBilleteras(red, pool.baseToken, direccion) : Promise.resolve(null),
    ]);
    json(res, 200, {
      ...lecturaDeSalida(pool, { posicionUsd: tamano, eventos, holders }),
      historia: await historiaDelPool(pool, holders),
      atribucion: cg.atribucion,
    });
  },

  // El mensaje exacto que hay que firmar. La app lo pide en vez de armarlo por
  // su cuenta, para que servidor y app no se desincronicen nunca.
  "GET /v1/watchlist/mensaje": async (url, res) => {
    const direccion = validarDireccion(url.searchParams.get("direccion"));
    if (!direccion) return malaPeticion(res, "direccion_invalida", "direccion must be valid base58.");
    const pools = (url.searchParams.get("pools") ?? "").split(",").filter(Boolean);
    if (!pools.length) return malaPeticion(res, "pools_vacio", "pools cannot be empty.");
    if (!pools.every((p) => validarDireccion(p))) {
      return malaPeticion(res, "pool_invalido", "every pool must be valid base58.");
    }
    const fecha = new Date().toISOString();
    json(res, 200, {
      fecha,
      mensaje: watchlist.mensajeDeWatchlist({ direccion, pools, fecha }),
    });
  },

  "GET /v1/watchlist": async (url, res) => {
    const direccion = validarDireccion(url.searchParams.get("direccion"));
    if (!direccion) return malaPeticion(res, "direccion_invalida", "direccion must be valid base58.");
    const lista = await watchlist.leer(direccion);
    json(res, 200, lista ?? { direccion, pools: [], fecha: null });
  },

  "POST /v1/watchlist": async (_url, res, req) => {
    let cuerpo;
    try {
      cuerpo = await cuerpoJson(req);
    } catch (err) {
      return malaPeticion(res, "cuerpo_ilegible", `Could not read the body: ${err.message}`);
    }
    const r = await watchlist.guardar(cuerpo, { buscarGenesis: genesisDe });
    if (!r.ok) return malaPeticion(res, r.codigo, r.error);
    json(res, 200, { guardado: true, pools: r.pools, seeker: r.seeker });
  },

  // Lo que la billetera conectada tiene en mainnet y es de Seeker: cuántos SKR
  // y si tiene un Seeker Genesis Token. El SKR se valora con CoinGecko, por el
  // pool más profundo de SKR, que es por donde saldrías.
  "GET /v1/billetera": async (url, res) => {
    const direccion = validarDireccion(url.searchParams.get("direccion"));
    if (!direccion) return malaPeticion(res, "direccion_invalida", "direccion must be valid base58.");
    const [billetera, pools] = await Promise.all([
      leerBilletera(direccion),
      cg.tokenPools("solana", SKR_MINT).catch(() => []),
    ]);
    const pool = pools.slice().sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0))[0] ?? null;
    const precioUsd = !pool ? null : pool.baseToken === SKR_MINT ? pool.priceUsd : pool.quotePriceUsd;
    const saldo = billetera.skr.saldo;
    json(res, 200, {
      ...billetera,
      skr: {
        ...billetera.skr,
        mint: SKR_MINT,
        precioUsd: precioUsd ?? null,
        valorUsd: saldo != null && precioUsd != null ? saldo * precioUsd : null,
        pool: pool?.poolAddress ?? null,
        fuentePrecio: pool ? { endpoint: "/networks/{network}/tokens/{token_address}/pools", campos: ["base_token_price_usd", "quote_token_price_usd"] } : null,
      },
      atribucion: cg.atribucion,
    });
  },

  // Qué mirar hoy. La semilla sigue estando (congelada, para que el poller
  // tenga historia), pero la lista de entrada se consulta en vivo: una semilla
  // de hace días es una lista de pools que ya murieron.
  "GET /v1/lista": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "red_no_soportada", "network is not supported. Today only: solana.");
    const fuente = url.searchParams.get("fuente") ?? "trending";
    if (!FUENTES_DE_LISTA.has(fuente)) {
      return malaPeticion(res, "fuente_invalida", `fuente must be one of: ${[...FUENTES_DE_LISTA].join(", ")}.`);
    }
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "tamano_invalido", "size must be a positive number in USD.");

    const r = await listaDeHoy(red, { fuente, posicionUsd: tamano });
    json(res, 200, { ...r, atribucion: cg.atribucion });
  },

  // El estado de varios pools en una llamada. La usa el trabajo en segundo
  // plano de la app para decidir si te avisa, y también la lista de entrada
  // para poder pintar el nivel de cada pool sin abrirlos uno por uno.
  "GET /v1/vigilancia": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "red_no_soportada", "network is not supported. Today only: solana.");
    const pools = (url.searchParams.get("pools") ?? "").split(",").filter(Boolean);
    if (!pools.length) return malaPeticion(res, "pools_vacio", "pools cannot be empty.");
    if (pools.length > MAXIMO_VIGILADOS) {
      return malaPeticion(res, "demasiados_pools", `No more than ${MAXIMO_VIGILADOS} pools per call.`);
    }
    if (!pools.every((p) => validarDireccion(p))) {
      return malaPeticion(res, "pool_invalido", "every pool must be a valid base58 address.");
    }
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "tamano_invalido", "size must be a positive number in USD.");

    const r = await vigilar(red, pools, { posicionUsd: tamano });
    json(res, 200, { ...r, atribucion: cg.atribucion });
  },

  "GET /v1/exit/token": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "red_no_soportada", "network is not supported. Today only: solana.");
    const token = validarDireccion(url.searchParams.get("token"));
    if (!token) return malaPeticion(res, "token_invalido", "token must be a valid base58 address.");
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "tamano_invalido", "size must be a positive number in USD.");

    const pools = await cg.tokenPools(red, token);
    if (!pools.length) return json(res, 404, {
      error: "That token has no pool we can read.",
      codigo: codigoDeError("token_sin_pools"),
    });
    // El pool más profundo es por donde realmente saldrías.
    const elegido = pools.slice().sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0))[0];

    const [eventos, holders] = await Promise.all([
      cg.liquidityEvents(red, elegido.poolAddress, { desde: Date.now() - 24 * 3600 * 1000 }),
      cg.mayoresBilleteras(red, token, elegido.poolAddress),
    ]);
    const lectura = lecturaDeSalida(elegido, { posicionUsd: tamano, eventos, holders });
    json(res, 200, {
      ...lectura,
      historia: await historiaDelPool(elegido, holders),
      atribucion: cg.atribucion,
      otrosPools: pools.length - 1,
      nota:
        pools.length > 1
          ? `This token has ${pools.length} pools. We read the deepest one, which is where you would actually get out.`
          : null,
    });
  },
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const clave = `${req.method} ${url.pathname}`;

  // /health queda fuera del límite: es el chequeo de salud del hosting.
  if (url.pathname !== "/health" && !dentroDelLimite(ipDe(req))) {
    return json(res, 429, {
      error: `Too many requests. The limit is ${LIMITE_POR_MINUTO} per minute.`,
      codigo: codigoDeError("demasiadas_peticiones"),
    });
  }
  const handler = rutas[clave];
  if (!handler) {
    return json(res, 404, {
      error: "Route not served.",
      codigo: codigoDeError("ruta_no_servida"),
      // Decir qué existe es honesto y además deja claro que esto no reenvía
      // cualquier ruta de CoinGecko.
      disponibles: Object.keys(rutas),
    });
  }
  try {
    await handler(url, res, req);
  } catch (err) {
    console.error(`[error] ${clave}:`, err.message);
    json(res, 502, {
      error: "The data source failed.",
      codigo: codigoDeError("fuente_fallo"),
      detalle: err.message,
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`KYWO proxy listening on ${HOST}:${PORT}`);
  console.log(`data source: ${cg.fuenteDatos}`);
  console.log(`Analyst key: ${cg.hasKey ? "yes" : "no (public data mode)"}`);
  // El poller vive en este mismo proceso. Ver poller.js para el por qué.
  arrancarPoller();
});
