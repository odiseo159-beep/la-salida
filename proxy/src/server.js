// Proxy de La Salida.
//
// La llave de CoinGecko vive aquí y NUNCA en el APK: cualquier cosa empaquetada
// en un APK se puede extraer, y una llave filtrada deja el proyecto fuera.
//
// Esto no es un proxy genérico. No reenvía rutas arbitrarias de CoinGecko:
// expone solo las lecturas que la app necesita, ya calculadas. Así la llave no
// queda al frente de una API abierta a cualquiera que encuentre esta URL.

import { createServer } from "node:http";
import * as cg from "./cg.js";
import { lecturaDeSalida, UMBRALES } from "./exit.js";
import { FUENTES_DE_LISTA, listaDeHoy, vigilar } from "./vigilancia.js";
import { leerSemilla } from "./semilla.js";
import { arrancarPoller } from "./poller.js";
import * as watchlist from "./watchlist.js";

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

const malaPeticion = (res, mensaje) => json(res, 400, { error: mensaje });

/** Lee el cuerpo de un POST como JSON, con tope de tamaño. */
async function cuerpoJson(req, maximoBytes = 16_384) {
  const trozos = [];
  let total = 0;
  for await (const trozo of req) {
    total += trozo.length;
    if (total > maximoBytes) throw new Error("El cuerpo es demasiado grande.");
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
    if (!red) return malaPeticion(res, "network no soportada. Hoy solo: solana.");
    const direccion = validarDireccion(url.searchParams.get("pool"));
    if (!direccion) return malaPeticion(res, "pool debe ser una dirección base58 válida.");
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "size debe ser un número positivo en USD.");

    const pool = await cg.pool(red, direccion);
    if (!pool) return json(res, 404, { error: "No encontramos ese pool." });

    const [eventos, holders] = await Promise.all([
      cg.liquidityEvents(red, direccion, { desde: Date.now() - 24 * 3600 * 1000 }),
      pool.baseToken ? cg.topHolders(red, pool.baseToken) : Promise.resolve(null),
    ]);
    json(res, 200, {
      ...lecturaDeSalida(pool, { posicionUsd: tamano, eventos, holders }),
      atribucion: cg.atribucion,
    });
  },

  // El mensaje exacto que hay que firmar. La app lo pide en vez de armarlo por
  // su cuenta, para que servidor y app no se desincronicen nunca.
  "GET /v1/watchlist/mensaje": async (url, res) => {
    const direccion = validarDireccion(url.searchParams.get("direccion"));
    if (!direccion) return malaPeticion(res, "direccion debe ser base58 válida.");
    const pools = (url.searchParams.get("pools") ?? "").split(",").filter(Boolean);
    if (!pools.length) return malaPeticion(res, "pools no puede ir vacío.");
    if (!pools.every((p) => validarDireccion(p))) {
      return malaPeticion(res, "cada pool debe ser base58 válido.");
    }
    const fecha = new Date().toISOString();
    json(res, 200, {
      fecha,
      mensaje: watchlist.mensajeDeWatchlist({ direccion, pools, fecha }),
    });
  },

  "GET /v1/watchlist": async (url, res) => {
    const direccion = validarDireccion(url.searchParams.get("direccion"));
    if (!direccion) return malaPeticion(res, "direccion debe ser base58 válida.");
    const lista = await watchlist.leer(direccion);
    json(res, 200, lista ?? { direccion, pools: [], fecha: null });
  },

  "POST /v1/watchlist": async (_url, res, req) => {
    let cuerpo;
    try {
      cuerpo = await cuerpoJson(req);
    } catch (err) {
      return malaPeticion(res, `No pude leer el cuerpo: ${err.message}`);
    }
    const r = await watchlist.guardar(cuerpo);
    if (!r.ok) return malaPeticion(res, r.error);
    json(res, 200, { guardado: true, pools: r.pools });
  },

  // Qué mirar hoy. La semilla sigue estando (congelada, para que el poller
  // tenga historia), pero la lista de entrada se consulta en vivo: una semilla
  // de hace días es una lista de pools que ya murieron.
  "GET /v1/lista": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "network no soportada. Hoy solo: solana.");
    const fuente = url.searchParams.get("fuente") ?? "trending";
    if (!FUENTES_DE_LISTA.has(fuente)) {
      return malaPeticion(res, `fuente debe ser una de: ${[...FUENTES_DE_LISTA].join(", ")}.`);
    }
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "size debe ser un número positivo en USD.");

    const r = await listaDeHoy(red, { fuente, posicionUsd: tamano });
    json(res, 200, { ...r, atribucion: cg.atribucion });
  },

  // El estado de varios pools en una llamada. La usa el trabajo en segundo
  // plano de la app para decidir si te avisa, y también la lista de entrada
  // para poder pintar el nivel de cada pool sin abrirlos uno por uno.
  "GET /v1/vigilancia": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "network no soportada. Hoy solo: solana.");
    const pools = (url.searchParams.get("pools") ?? "").split(",").filter(Boolean);
    if (!pools.length) return malaPeticion(res, "pools no puede ir vacío.");
    if (pools.length > MAXIMO_VIGILADOS) {
      return malaPeticion(res, `No más de ${MAXIMO_VIGILADOS} pools por llamada.`);
    }
    if (!pools.every((p) => validarDireccion(p))) {
      return malaPeticion(res, "cada pool debe ser una dirección base58 válida.");
    }
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "size debe ser un número positivo en USD.");

    const r = await vigilar(red, pools, { posicionUsd: tamano });
    json(res, 200, { ...r, atribucion: cg.atribucion });
  },

  "GET /v1/exit/token": async (url, res) => {
    const red = validarRed(url.searchParams.get("network"));
    if (!red) return malaPeticion(res, "network no soportada. Hoy solo: solana.");
    const token = validarDireccion(url.searchParams.get("token"));
    if (!token) return malaPeticion(res, "token debe ser una dirección base58 válida.");
    const tamano = validarTamano(url.searchParams.get("size"));
    if (Number.isNaN(tamano)) return malaPeticion(res, "size debe ser un número positivo en USD.");

    const pools = await cg.tokenPools(red, token);
    if (!pools.length) return json(res, 404, { error: "Ese token no tiene pools que podamos leer." });
    // El pool más profundo es por donde realmente saldrías.
    const elegido = pools.slice().sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0))[0];

    const [eventos, holders] = await Promise.all([
      cg.liquidityEvents(red, elegido.poolAddress, { desde: Date.now() - 24 * 3600 * 1000 }),
      cg.topHolders(red, token),
    ]);
    const lectura = lecturaDeSalida(elegido, { posicionUsd: tamano, eventos, holders });
    json(res, 200, {
      ...lectura,
      atribucion: cg.atribucion,
      otrosPools: pools.length - 1,
      nota:
        pools.length > 1
          ? `Este token tiene ${pools.length} pools. Leímos el más profundo, que es por donde saldrías.`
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
      error: `Demasiadas peticiones. El límite es ${LIMITE_POR_MINUTO} por minuto.`,
    });
  }
  const handler = rutas[clave];
  if (!handler) {
    return json(res, 404, {
      error: "Ruta no servida.",
      // Decir qué existe es honesto y además deja claro que esto no reenvía
      // cualquier ruta de CoinGecko.
      disponibles: Object.keys(rutas),
    });
  }
  try {
    await handler(url, res, req);
  } catch (err) {
    console.error(`[error] ${clave}:`, err.message);
    json(res, 502, { error: "La fuente de datos falló.", detalle: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`La Salida proxy escuchando en ${HOST}:${PORT}`);
  console.log(`fuente de datos: ${cg.fuenteDatos}`);
  console.log(`llave Analyst: ${cg.hasKey ? "sí" : "no (modo datos públicos)"}`);
  // El poller vive en este mismo proceso. Ver poller.js para el por qué.
  arrancarPoller();
});
