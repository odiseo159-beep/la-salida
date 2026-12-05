// La watchlist: qué pools vigila cada billetera.
//
// Se guarda solo si viene FIRMADA por la billetera que dice ser. Eso es lo que
// hace que el registro valga algo: nadie puede meter pools en la lista de otro,
// y cada línea del archivo carga la firma que la autoriza.

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { RUTA_DATOS } from "./semilla.js";
import { fechaDentroDeVentana, firmaValida, mensajeDeWatchlist } from "./firma.js";

const ARCHIVO = join(RUTA_DATOS, "watchlist.jsonl");
const MAXIMO_POOLS = 50;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,64}$/;

/**
 * Guarda una watchlist firmada.
 * @returns {{ok: true, pools: string[]}|{ok: false, error: string}}
 */
export async function guardar({ direccion, pools, fecha, firma }) {
  if (!BASE58.test(direccion ?? "")) {
    return { ok: false, error: "direccion debe ser una llave pública base58 de Solana." };
  }
  if (!Array.isArray(pools) || pools.length === 0) {
    return { ok: false, error: "pools debe traer al menos un pool." };
  }
  if (pools.length > MAXIMO_POOLS) {
    return { ok: false, error: `No más de ${MAXIMO_POOLS} pools por watchlist.` };
  }
  if (!pools.every((p) => typeof p === "string" && BASE58.test(p))) {
    return { ok: false, error: "cada pool debe ser una dirección base58 válida." };
  }
  if (!fechaDentroDeVentana(fecha)) {
    return {
      ok: false,
      // Decir por qué: una firma vieja no es una firma inválida, y la app tiene
      // que saber que lo que toca es volver a firmar, no reintentar igual.
      error: "La fecha de la firma está fuera de la ventana. Firma de nuevo.",
    };
  }

  const mensaje = mensajeDeWatchlist({ direccion, pools, fecha });
  if (!firmaValida({ direccion, mensaje, firmaBase58: firma ?? "" })) {
    return { ok: false, error: "La firma no corresponde a esa billetera y ese mensaje." };
  }

  const ordenados = [...new Set(pools)].sort();
  await mkdir(RUTA_DATOS, { recursive: true });
  await appendFile(
    ARCHIVO,
    JSON.stringify({ direccion, pools: ordenados, fecha, firma, guardadoEn: new Date().toISOString() }) + "\n",
    "utf8",
  );
  return { ok: true, pools: ordenados };
}

/** La watchlist vigente de una billetera: la última que firmó. */
export async function leer(direccion) {
  let texto;
  try {
    texto = await readFile(ARCHIVO, "utf8");
  } catch {
    return null;
  }
  let ultima = null;
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      const fila = JSON.parse(linea);
      if (fila.direccion === direccion) ultima = fila;
    } catch {
      // Una línea corrupta no debe tumbar la lectura.
    }
  }
  if (!ultima) return null;
  return { direccion: ultima.direccion, pools: ultima.pools, fecha: ultima.fecha };
}

export { mensajeDeWatchlist };
