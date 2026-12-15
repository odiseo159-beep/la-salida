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
 * @returns {{ok: true, pools: string[]}|{ok: false, codigo: string, error: string}}
 */
export async function guardar({ direccion, pools, fecha, firma }, { buscarGenesis = null } = {}) {
  if (!BASE58.test(direccion ?? "")) {
    return { ok: false, codigo: "direccion_invalida", error: "direccion must be a base58 Solana public key." };
  }
  if (!Array.isArray(pools) || pools.length === 0) {
    return { ok: false, codigo: "pools_vacio", error: "pools must carry at least one pool." };
  }
  if (pools.length > MAXIMO_POOLS) {
    return { ok: false, codigo: "demasiados_pools", error: `No more than ${MAXIMO_POOLS} pools per watchlist.` };
  }
  if (!pools.every((p) => typeof p === "string" && BASE58.test(p))) {
    return { ok: false, codigo: "pool_invalido", error: "every pool must be a valid base58 address." };
  }
  if (!fechaDentroDeVentana(fecha)) {
    return {
      ok: false,
      codigo: "firma_vencida",
      // Decir por qué: una firma vieja no es una firma inválida, y la app tiene
      // que saber que lo que toca es volver a firmar, no reintentar igual.
      error: "The signature timestamp is outside the window. Sign again.",
    };
  }

  const mensaje = mensajeDeWatchlist({ direccion, pools, fecha });
  if (!firmaValida({ direccion, mensaje, firmaBase58: firma ?? "" })) {
    return { ok: false, codigo: "firma_invalida", error: "The signature does not match that wallet and that message." };
  }

  const ordenados = [...new Set(pools)].sort();
  // La firma ya probó que quien firma controla la billetera. Con eso, el
  // Genesis Token que esa billetera tiene en mainnet prueba que es de un Seeker:
  // es la verificación que recomienda Solana Mobile (tener el SGT + firmar +
  // que esa mint no haya verificado ya otra billetera).
  const seeker = buscarGenesis ? await verificarSeeker(direccion, buscarGenesis) : null;
  await mkdir(RUTA_DATOS, { recursive: true });
  await appendFile(
    ARCHIVO,
    JSON.stringify({
      direccion, pools: ordenados, fecha, firma,
      ...(seeker?.verificado ? { genesis: seeker.mint } : {}),
      guardadoEn: new Date().toISOString(),
    }) + "\n",
    "utf8",
  );
  return { ok: true, pools: ordenados, seeker };
}

/**
 * ¿Esta billetera, que acaba de firmar, es de un Seeker?
 * Nunca tira: si mainnet no contesta, la lista se guarda igual y se dice por qué
 * no se pudo verificar.
 */
async function verificarSeeker(direccion, buscarGenesis) {
  let mint;
  try {
    mint = await buscarGenesis(direccion);
  } catch (err) {
    console.error(`[seeker] ${direccion}: ${err.message}`);
    return { verificado: false, mint: null, razon: "mainnet_no_responde" };
  }
  if (!mint) return { verificado: false, mint: null, razon: "sin_genesis" };
  // Un SGT solo se mueve entre cuentas del mismo dueño, y la mint no cambia.
  // Si esa mint ya verificó otra billetera, una misma persona estaría contando
  // como dos: no se verifica otra vez.
  const otra = (await filas()).find((f) => f.genesis === mint && f.direccion !== direccion);
  if (otra) return { verificado: false, mint, razon: "genesis_ya_usado" };
  return { verificado: true, mint };
}

async function filas() {
  let texto;
  try {
    texto = await readFile(ARCHIVO, "utf8");
  } catch {
    return [];
  }
  const salida = [];
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      salida.push(JSON.parse(linea));
    } catch {
      // Una línea corrupta no debe tumbar la lectura.
    }
  }
  return salida;
}

/** La watchlist vigente de una billetera: la última que firmó. */
export async function leer(direccion) {
  const ultima = (await filas()).filter((f) => f.direccion === direccion).at(-1);
  if (!ultima) return null;
  return {
    direccion: ultima.direccion, pools: ultima.pools, fecha: ultima.fecha,
    seekerVerificado: Boolean(ultima.genesis),
  };
}

export { mensajeDeWatchlist };
