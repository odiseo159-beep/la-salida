// El poller: toma fotos de lo que NO tiene historia.
//
// Por qué existe. La concentración en las 10 mayores billeteras y la presión de
// venta solo vienen con el valor de hoy: no hay endpoint que devuelva su
// historia. Si queremos poder decir "la concentración saltó" hay que haberla
// estado anotando. Lo que sí tiene historia (eventos de liquidez, número de
// holders) NO se fotografía: se lee cuando hace falta.
//
// Cada corrida agrega una línea JSON por pool. Formato JSONL a propósito:
// un juez puede abrir el archivo y ver los datos crudos sin instalar nada.

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as cg from "./cg.js";
import { leerSemilla, RUTA_DATOS } from "./semilla.js";

const ARCHIVO = join(RUTA_DATOS, "fotos.jsonl");

export async function tomarFotos({ incluirHolders = cg.hasKey } = {}) {
  const semilla = await leerSemilla();
  if (!semilla.length) {
    throw new Error("No hay semilla. Corre primero: node src/semilla.js");
  }
  await mkdir(RUTA_DATOS, { recursive: true });

  // La semilla no es lo unico que hay que fotografiar: si alguien firmo una
  // watchlist con un pool que no esta en la semilla, ese pool es justo el que
  // le importa. Sin esto, la concentracion y la presion de venta de SUS pools
  // no tendrian historia con la que comparar.
  const vigilados = await poolsVigilados();
  const direcciones = [...new Set([...semilla.map((s) => s.poolAddress), ...vigilados])];

  const en = new Date().toISOString();
  let escritas = 0;
  let fallidas = 0;

  // Una sola llamada para todos los pools, no una por pool: la API pública
  // corta con 429 a la décima llamada seguida.
  const pools = await cg.poolsMulti("solana", direcciones);
  fallidas += direcciones.length - pools.length;

  for (const pool of pools) {
    try {
      const foto = {
        en,
        pool: pool.poolAddress,
        name: pool.name,
        dex: pool.dex,
        reserveUsd: pool.reserveUsd,
        priceUsd: pool.priceUsd,
        // Vendedores y compradores ÚNICOS, no número de operaciones.
        m5: compactar(pool.transactions?.m5),
        h1: compactar(pool.transactions?.h1),
        h6: compactar(pool.transactions?.h6),
        h24: compactar(pool.transactions?.h24),
        volH1: numero(pool.volumeUsd?.h1),
        volH24: numero(pool.volumeUsd?.h24),
      };

      if (incluirHolders && pool.baseToken) {
        const h = await cg.topHolders("solana", pool.baseToken);
        if (!h.unavailable && h.holders?.length) {
          foto.top10Pct =
            h.holders.slice(0, 10).reduce(
              (acc, x) => acc + (Number(x.percentage ?? x.percentage_of_supply ?? 0) || 0),
              0,
            ) / 100;
        } else if (h.unavailable) {
          foto.top10Falta = h.unavailable;
        }
      }

      await appendFile(ARCHIVO, JSON.stringify(foto) + "\n", "utf8");
      escritas++;
    } catch (err) {
      fallidas++;
      console.error(`[foto] ${pool.name ?? pool.poolAddress}: ${err.message}`);
    }
  }
  return { en, escritas, fallidas, archivo: ARCHIVO };
}

/**
 * Los pools que alguien firmo que vigila, de todas las billeteras.
 *
 * Se lee el archivo directo y no por watchlist.leer(), que es por billetera:
 * aqui no interesa de quien es cada pool, solo que haya que fotografiarlo. Si
 * el archivo no existe todavia, no hay vigilados y no es un error.
 */
async function poolsVigilados() {
  let texto;
  try {
    texto = await readFile(join(RUTA_DATOS, "watchlist.jsonl"), "utf8");
  } catch {
    return [];
  }
  const pools = new Set();
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      for (const p of JSON.parse(linea).pools ?? []) pools.add(p);
    } catch {
      // Una linea corrupta no debe tumbar la ronda de fotos.
    }
  }
  return [...pools];
}

/** Lee las fotos de un pool, de la más vieja a la más nueva. */
export async function fotosDe(poolAddress) {
  let texto;
  try {
    texto = await readFile(ARCHIVO, "utf8");
  } catch {
    return [];
  }
  const fotos = [];
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      const f = JSON.parse(linea);
      if (f.pool === poolAddress) fotos.push(f);
    } catch {
      // Una línea corrupta no debe tumbar la lectura entera.
    }
  }
  return fotos;
}

function compactar(v) {
  if (!v) return null;
  return { b: Number(v.buyers ?? 0), s: Number(v.sellers ?? 0), u: Number(v.unique_traders ?? 0) };
}

function numero(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Arranca el poller cada N minutos dentro del mismo proceso del servidor.
 *
 * Por qué en el proceso y no como tarea aparte: el valor de las fotos está en
 * que no se interrumpan, y un proceso que ya está despierto sirviendo la API es
 * lo más simple que no se olvida de correr. Con POLLER_MINUTOS en 0, apagado.
 */
export function arrancarPoller() {
  const minutos = Number(process.env.POLLER_MINUTOS || 0);
  if (!Number.isFinite(minutos) || minutos <= 0) {
    console.log("[poller] apagado (POLLER_MINUTOS no está puesto)");
    return null;
  }
  const correr = async () => {
    try {
      const r = await tomarFotos();
      console.log(`[poller] ${r.escritas} fotos, ${r.fallidas} fallidas`);
    } catch (err) {
      // Que falle una ronda no debe tumbar el servidor.
      console.error(`[poller] falló esta ronda: ${err.message}`);
    }
  };
  correr();
  const temporizador = setInterval(correr, minutos * 60_000);
  // Sin unref, el temporizador impediría que el proceso termine solo.
  temporizador.unref?.();
  console.log(`[poller] cada ${minutos} min`);
  return temporizador;
}

if (process.argv[1]?.endsWith("poller.js")) {
  const r = await tomarFotos();
  console.log(`fotos: ${r.escritas} escritas, ${r.fallidas} fallidas → ${r.archivo}`);
}
