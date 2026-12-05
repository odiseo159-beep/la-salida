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

  const en = new Date().toISOString();
  let escritas = 0;
  let fallidas = 0;

  // Una sola llamada para todos los pools, no una por pool: la API pública
  // corta con 429 a la décima llamada seguida.
  const pools = await cg.poolsMulti(
    "solana",
    semilla.map((s) => s.poolAddress),
  );
  fallidas += semilla.length - pools.length;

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

if (process.argv[1]?.endsWith("poller.js")) {
  const r = await tomarFotos();
  console.log(`fotos: ${r.escritas} escritas, ${r.fallidas} fallidas → ${r.archivo}`);
}
