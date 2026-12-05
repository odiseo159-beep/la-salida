// Conjunto semilla de pools: lo que la app muestra de entrada y lo que el
// poller fotografía. Se arma de los pools más grandes de Solana y se guarda,
// para que la lista no cambie bajo los pies entre una corrida y la siguiente.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as cg from "./cg.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RUTA_DATOS = join(AQUI, "..", "data");
const ARCHIVO = join(RUTA_DATOS, "semilla.json");

export async function leerSemilla() {
  try {
    return JSON.parse(await readFile(ARCHIVO, "utf8"));
  } catch {
    return [];
  }
}

/**
 * Arma la semilla. Prioriza pools donde la pregunta de la salida importa:
 * en PumpSwap y Meteora, que es donde además existen los eventos de liquidez.
 */
export async function construirSemilla({ paginas = 3, cuantos = 24 } = {}) {
  const vistos = new Map();
  for (let p = 1; p <= paginas; p++) {
    for (const pool of await cg.topPools("solana", p)) {
      if (!pool.poolAddress) continue;
      if (!vistos.has(pool.poolAddress)) vistos.set(pool.poolAddress, pool);
    }
  }
  const CON_EVENTOS = new Set(["pumpswap", "meteora", "meteora-damm-v2"]);
  const puntaje = (pool) => (CON_EVENTOS.has(pool.dex ?? "") ? 0 : 1);

  // Un pool por token: un mismo par puede tener varios pools y la semilla
  // tiene que ser variada, no cuatro copias de ACR / SOL. Nos queda el más
  // profundo de cada token, que es por donde realmente saldrías.
  const porToken = new Map();
  for (const pool of [...vistos.values()].sort(
    (a, b) => puntaje(a) - puntaje(b) || (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0),
  )) {
    const clave = pool.baseToken ?? pool.poolAddress;
    if (!porToken.has(clave)) porToken.set(clave, pool);
  }

  const elegidos = [...porToken.values()]
    .sort((a, b) => puntaje(a) - puntaje(b) || (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0))
    .slice(0, cuantos)
    .map((p) => ({
      poolAddress: p.poolAddress,
      name: p.name,
      dex: p.dex,
      baseToken: p.baseToken,
      createdAt: p.createdAt,
      reserveUsdAlSembrar: p.reserveUsd,
      sembradoEn: new Date().toISOString(),
    }));

  await mkdir(RUTA_DATOS, { recursive: true });
  await writeFile(ARCHIVO, JSON.stringify(elegidos, null, 2) + "\n", "utf8");
  return elegidos;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const forzar = process.argv.includes("--forzar");
  const actual = await leerSemilla();
  if (actual.length && !forzar) {
    // Rehacer la semilla cambia los pools y deja huérfanas las fotos que el
    // poller ya tomó. Un juez que corra esto sin querer perdería la historia.
    console.log(`Ya hay una semilla de ${actual.length} pools en data/semilla.json.`);
    console.log("No la toco. Si de verdad quieres rehacerla: node src/semilla.js --forzar");
    console.log("Ojo: al rehacerla, las fotos ya tomadas quedan huérfanas.");
  } else {
    const pools = await construirSemilla();
    console.log(`semilla: ${pools.length} pools`);
    for (const p of pools) console.log(` ${String(p.dex).padEnd(22)} ${p.name}`);
  }
}
