// Cliente de datos de mercado. Cero dependencias.
//
// Dos fuentes, a propósito:
//   - CoinGecko Pro (con llave) para todo lo que requiere plan Analyst:
//     eventos de liquidez, holders_chart, top_holders, megafilter.
//   - La API pública de GeckoTerminal para lo que no requiere llave:
//     pools, reserva, transacciones por ventana, edad del pool.
//
// La llave vive SOLO aquí, en el servidor. Nunca viaja al APK.

import { setTimeout as sleep } from "node:timers/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Carga el .env sin dependencias. Node 22 trae loadEnvFile.
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENV = join(RAIZ, ".env");
if (existsSync(ENV) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(ENV);
  } catch (err) {
    console.error(`[env] could not read ${ENV}: ${err.message}`);
  }
}

const PRO = "https://pro-api.coingecko.com/api/v3";
// La API pública de GeckoTerminal sirve los MISMOS endpoints onchain con la
// misma forma de respuesta. Se usa solo como respaldo para desarrollar sin
// llave: el producto que se entrega va contra la API de CoinGecko.
const GT_PUBLICA = "https://api.geckoterminal.com/api/v2";

const KEY = process.env.COINGECKO_API_KEY || "";
export const hasKey = KEY.length > 0;
export const fuenteDatos = hasKey ? "coingecko" : "geckoterminal_publica";

// La atribucion que piden las reglas de uso de la marca, en las palabras que
// ellos aprueban y con el enlace que les corresponde:
// https://brand.coingecko.com/resources/attribution-guide
//
// Cambia segun por donde salieron los datos, porque atribuir CoinGecko a datos
// de otro proveedor esta prohibido por esa misma guia. Y se manda al cliente en
// vez de escribirla en la app, para que no se pueda quedar desfasada de la
// fuente real.
//
// La app la muestra pegada a los datos, que es donde la guia la quiere.
export const atribucion = hasKey
  ? {
      // La cadena LITERAL de su guia, con la g minuscula incluida: la regla es
      // seguir su guia, no corregirle la tipografia a la marca.
      texto: "Powered by Coingecko API",
      enlace: "https://www.coingecko.com/en/api/",
      proveedor: "CoinGecko",
    }
  : {
      texto: "On-chain data provided by GeckoTerminal",
      enlace: "https://www.geckoterminal.com",
      proveedor: "GeckoTerminal",
    };

const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value, ttlSeconds) {
  cache.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

async function request(url, { headers = {}, ttl = 30, label = "" } = {}) {
  const cached = cacheGet(url);
  if (cached) return cached;

  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(400 * attempt);
    let res;
    try {
      res = await fetch(url, {
        headers: { accept: "application/json", ...headers },
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      lastError = err;
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      lastError = new Error(`${label || url} returned ${res.status}`);
      // La API pública limita a ~30 llamadas por minuto. Con 400 ms no alcanza:
      // ante un 429 hay que esperar segundos, no milisegundos.
      if (res.status === 429) await sleep(2500 * (attempt + 1));
      continue;
    }
    if (!res.ok) {
      // 400 y 401 no se reintentan: son nuestro error, no del servidor.
      const body = await res.text().catch(() => "");
      const err = new Error(`${label || url} returned ${res.status}`);
      err.status = res.status;
      err.body = body.slice(0, 300);
      throw err;
    }
    const json = await res.json();
    cacheSet(url, json, ttl);
    return json;
  }
  throw lastError ?? new Error(`${label || url} did not answer`);
}

const pro = (path, opts) =>
  request(PRO + path, {
    ...opts,
    headers: { "x-cg-pro-api-key": KEY },
  });

/**
 * Un endpoint onchain. Con llave va a la API de CoinGecko, que es la que el
 * producto usa de verdad; sin llave cae al espejo público de GeckoTerminal,
 * que responde lo mismo, para poder desarrollar.
 * Las rutas de CoinGecko son las de GeckoTerminal con el prefijo /onchain.
 */
const onchain = (path, opts) =>
  hasKey
    ? pro("/onchain" + path, opts)
    : request(GT_PUBLICA + path, opts);

// ---------- sin llave ----------

/** Los pools de un token, el más líquido primero. */
export async function tokenPools(network, tokenAddress) {
  const json = await onchain(
    `/networks/${network}/tokens/${tokenAddress}/pools?page=1`,
    { ttl: 60, label: "tokenPools" },
  );
  return (json.data ?? []).map(normalizePool);
}

/** Un pool por dirección. */
export async function pool(network, poolAddress) {
  const json = await onchain(`/networks/${network}/pools/${poolAddress}`, {
    ttl: 30,
    label: "pool",
  });
  return json.data ? normalizePool(json.data) : null;
}

/**
 * Varios pools en UNA sola llamada, de a 30 direcciones.
 * Es la diferencia entre 24 llamadas (que la API pública corta con 429) y una.
 */
export async function poolsMulti(network, poolAddresses) {
  const resultado = [];
  for (let i = 0; i < poolAddresses.length; i += 30) {
    const lote = poolAddresses.slice(i, i + 30);
    const json = await onchain(`/networks/${network}/pools/multi/${lote.join(",")}`, {
      ttl: 30,
      label: "poolsMulti",
    });
    for (const raw of json.data ?? []) resultado.push(normalizePool(raw));
  }
  return resultado;
}

/** Los pools más grandes de una red. Sirve de conjunto semilla. */
export async function topPools(network, page = 1) {
  const json = await onchain(`/networks/${network}/pools?page=${page}`, {
    ttl: 120,
    label: "topPools",
  });
  return (json.data ?? []).map(normalizePool);
}

/**
 * Los pools que se estan moviendo hoy.
 *
 * Para que: la semilla esta congelada a proposito —el poller necesita pools
 * estables para tener historia—, pero un pool de hace una semana que ya murio no
 * sirve para probar nada. Esta es la lista viva.
 *
 * Lo bueno: la respuesta trae los mismos atributos que /pools/multi, asi que de
 * una sola llamada sale la lista Y el nivel de salida de cada pool, sin pedir
 * nada mas.
 *
 * `duration` ordena por el movimiento de esa ventana: 5m, 1h, 6h o 24h.
 */
export async function trendingPools(network, { duration = "24h", page = 1 } = {}) {
  const json = await onchain(
    `/networks/${network}/trending_pools?duration=${duration}&page=${page}`,
    { ttl: 60, label: "trendingPools" },
  );
  return (json.data ?? []).map(normalizePool);
}

/** Los pools recien creados de una red. */
export async function newPools(network, { page = 1 } = {}) {
  const json = await onchain(`/networks/${network}/new_pools?page=${page}`, {
    ttl: 60,
    label: "newPools",
  });
  return (json.data ?? []).map(normalizePool);
}

/** Los DEX de una red, con su id exacto. */
export async function dexes(network) {
  const json = await onchain(`/networks/${network}/dexes?page=1`, {
    ttl: 86400,
    label: "dexes",
  });
  return (json.data ?? []).map((d) => ({
    id: String(d.id).replace(`${network}_`, ""),
    name: d.attributes?.name ?? null,
  }));
}

function normalizePool(raw) {
  const a = raw.attributes ?? {};
  const rel = raw.relationships ?? {};
  const stripNetwork = (id) => (id ? String(id).split("_").slice(1).join("_") : null);
  return {
    poolAddress: a.address ?? stripNetwork(raw.id),
    name: a.name ?? null,
    dex: rel.dex?.data?.id ?? null,
    baseToken: stripNetwork(rel.base_token?.data?.id),
    quoteToken: stripNetwork(rel.quote_token?.data?.id),
    createdAt: a.pool_created_at ?? null,
    priceUsd: num(a.base_token_price_usd),
    quotePriceUsd: num(a.quote_token_price_usd),
    reserveUsd: num(a.reserve_in_usd),
    fdvUsd: num(a.fdv_usd),
    volumeUsd: a.volume_usd ?? {},
    transactions: a.transactions ?? {},
    priceChange: a.price_change_percentage ?? {},
  };
}

// ---------- requieren plan Analyst ----------

/**
 * Eventos de agregar y retirar liquidez.
 * OJO: solo Solana, y solo PumpSwap y Meteora DAMM v2. Cualquier otro DEX
 * devuelve 400. La historia arranca en mayo de 2026.
 */
export async function liquidityEvents(
  network,
  poolAddress,
  { kind, perPage = 50, desde = null, paginasMaximas = 6 } = {},
) {
  if (!hasKey) return { unavailable: "sin_llave", events: [] };
  const corte = desde ? new Date(desde).getTime() : null;
  const events = [];
  let cursor = null;
  let completo = true;
  try {
    // Pagina con cursor hasta pasar el corte de tiempo. Sin esto, en un pool
    // movido las 50 primeras filas son de los últimos minutos y el conteo de
    // 24 h queda corto.
    for (let pagina = 0; pagina < paginasMaximas; pagina++) {
      const params = new URLSearchParams({ per_page: String(perPage) });
      if (kind) params.set("kind", kind);
      if (cursor) params.set("cursor", cursor);
      const json = await pro(
        `/onchain/networks/${network}/pools/${poolAddress}/liquidity_events?${params}`,
        { ttl: 60, label: "liquidityEvents" },
      );
      const lote = (json.data ?? []).map((e) => ({
        kind: e.attributes.kind,
        at: e.attributes.block_timestamp,
        usd: num(e.attributes.volume_in_usd),
        txHash: e.attributes.tx_hash,
        from: e.attributes.tx_from_address,
      }));
      events.push(...lote);
      cursor = json.meta?.next_cursor ?? null;
      if (!cursor) break;
      if (corte && lote.length && new Date(lote[lote.length - 1].at).getTime() < corte) break;
      if (pagina === paginasMaximas - 1) completo = false;
    }
    return { events, completo };
  } catch (err) {
    // El DEX no está cubierto: eso es un hecho sobre el pool, no una falla nuestra.
    if (err.status === 400) return { unavailable: "dex_no_cubierto", events: [] };
    if (err.status === 401) return { unavailable: "llave_rechazada", events: [] };
    // Esto es UNA señal de varias: que este endpoint se caiga no puede dejar a
    // la persona sin el resto de la lectura. Se dice que falta y se sigue.
    console.error(`[liquidityEvents] ${poolAddress}: ${err.message}`);
    return { unavailable: "no_respondio", events: [] };
  }
}

/** Serie histórica del número de holders. En Beta, según CoinGecko. */
export async function holdersChart(network, tokenAddress, days = 30) {
  if (!hasKey) return { unavailable: "sin_llave", points: [] };
  try {
    const json = await pro(
      `/onchain/networks/${network}/tokens/${tokenAddress}/holders_chart?days=${days}`,
      { ttl: 3600, label: "holdersChart" },
    );
    const list = json.data?.attributes?.token_holders_list ?? [];
    return { points: list.map(([at, count]) => ({ at, count })) };
  } catch (err) {
    if (err.status === 400 || err.status === 404) return { unavailable: "sin_datos", points: [] };
    if (err.status === 401) return { unavailable: "llave_rechazada", points: [] };
    throw err;
  }
}

/**
 * Las cuentas que guardan los fondos de los pools, no de personas. En estos DEX
 * la dueña de la bóveda no es el pool sino una autoridad compartida por todos,
 * así que comparar contra la dirección del pool no alcanza. Comprobadas una por
 * una en la cadena el 14-dic-2026, leyendo quién custodia el token de un pool
 * real de cada tipo. PumpSwap, pump.fun, Meteora DLMM y Raydium CLMM no están
 * aquí porque ahí la dueña sí es la dirección del pool.
 */
const AUTORIDADES_DE_DEX = new Set([
  "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1", // Raydium AMM v4
  "GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL", // Raydium CPMM
  "WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh", // Raydium LaunchLab
  "HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC", // Meteora DAMM v2
  "FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM", // Meteora DBC
]);

/** Quita de una lista de holders lo que es un pool y no una billetera. */
export function soloBilleteras(holders, pools = []) {
  const fuera = new Set([...AUTORIDADES_DE_DEX, ...pools]);
  return holders.filter((h) => !fuera.has(h.address));
}

/**
 * Los mayores holders SIN los pools.
 *
 * Por qué. `top_holders` cuenta al propio pool como un holder más. En un pool
 * real, el pool guardaba el 86,6 % del suministro y la señal decía "las 10
 * billeteras más grandes tienen el 99,7 %", en alarma. Era al revés: esos tokens
 * son lo que hay para comprar, no alguien que te va a vender encima.
 *
 * Se quitan también los OTROS pools del token. Si esa segunda llamada falla, se
 * sigue con el pool que se está mirando, que es el que más pesa.
 */
export async function mayoresBilleteras(network, tokenAddress, poolAddress) {
  const r = await topHolders(network, tokenAddress);
  // En orden y no a la vez: de un token recién creado no hay holders, y así no
  // se gasta la segunda llamada en él. La lista pide esto por cada fila.
  if (r.unavailable) return r;
  const otros = await direccionesDePools(network, tokenAddress);
  const holders = soloBilleteras(r.holders, [poolAddress, ...otros]);
  return holders.length ? { holders } : { unavailable: "sin_datos", holders: [] };
}

/**
 * Qué pools tiene un token, solo las direcciones, recordadas 15 minutos.
 *
 * Con memoria aparte de la de `tokenPools`: las direcciones casi no cambian,
 * pero esa misma respuesta trae la reserva y el volumen, que sí, y alargarle la
 * vida le mostraría a alguien una reserva de hace un cuarto de hora.
 */
async function direccionesDePools(network, tokenAddress) {
  const clave = `direcciones:${network}:${tokenAddress}`;
  const guardadas = cacheGet(clave);
  if (guardadas) return guardadas;
  try {
    const direcciones = (await tokenPools(network, tokenAddress)).map((p) => p.poolAddress);
    cacheSet(clave, direcciones, 900);
    return direcciones;
  } catch {
    return [];
  }
}

/**
 * Los mayores holders de un token. Solo el valor de hoy: no hay historia.
 * Se piden 40, el máximo en Solana, y no los 10 que vienen por defecto: al
 * quitar los pools tienen que seguir quedando diez billeteras.
 */
export async function topHolders(network, tokenAddress) {
  if (!hasKey) return { unavailable: "sin_llave", holders: [] };
  try {
    const json = await pro(
      `/onchain/networks/${network}/tokens/${tokenAddress}/top_holders?holders=40`,
      { ttl: 900, label: "topHolders" },
    );
    const holders = json.data?.attributes?.holders ?? [];
    // Un token recién creado responde 200 con la lista vacía. Eso no es "nadie
    // concentra nada": es que todavía no hay datos, y hay que decirlo.
    if (!holders.length) return { unavailable: "sin_datos", holders: [] };
    return { holders };
  } catch (err) {
    if (err.status === 400 || err.status === 404) return { unavailable: "sin_datos", holders: [] };
    if (err.status === 401) return { unavailable: "llave_rechazada", holders: [] };
    console.error(`[topHolders] ${tokenAddress}: ${err.message}`);
    return { unavailable: "no_respondio", holders: [] };
  }
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
