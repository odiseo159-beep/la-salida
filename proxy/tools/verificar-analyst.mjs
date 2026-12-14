// Las señales que da la llave, contra los casos que salieron al probarlas con
// datos reales el 14-dic-2026. Sin red y sin llave: casos armados a mano.

import { mayoresBilleteras, soloBilleteras } from "../src/cg.js";
import { lecturaDeSalida, top10De } from "../src/exit.js";

let fallas = 0;
const prueba = (nombre, ok, detalle = "") => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${nombre}${ok || !detalle ? "" : `  → ${detalle}`}`);
  if (!ok) fallas++;
};

const ahora = new Date("2026-12-14T23:00:00Z");
const hace = (h) => new Date(ahora.getTime() - h * 3_600_000).toISOString();
const POOL = { poolAddress: "POOL", name: "T / SOL", dex: "pumpswap", baseToken: "T", reserveUsd: 10_000, transactions: {} };
const leer = (opciones) => lecturaDeSalida(POOL, { ahora, ...opciones });
const hallazgo = (r, id) => r.hallazgos.find((h) => h.id === id);
const billeteras = Array.from({ length: 12 }, (_, i) => ({ address: `W${i}`, percentage: "1.0" }));

// ---- concentración: el pool no es una billetera ----
const conPool = [{ address: "POOL", percentage: "86.6" }, ...billeteras];
const limpio = top10De({ holders: soloBilleteras(conPool, ["POOL"]) });
prueba("the pool itself is not counted as a wallet", Math.abs(limpio - 0.1) < 1e-9, String(limpio));
const conAutoridad = [{ address: "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1", percentage: "40" }, ...billeteras];
prueba("a DEX vault authority is not a wallet", Math.abs(top10De({ holders: soloBilleteras(conAutoridad) }) - 0.1) < 1e-9);
prueba("ten wallets are still left after removing pools", soloBilleteras(conPool, ["POOL"]).length >= 10);
if (!process.env.COINGECKO_API_KEY) {
  prueba("without a key it says so", (await mayoresBilleteras("solana", "T", "POOL")).unavailable === "sin_llave");
}
const sinDatos = leer({ holders: { unavailable: "sin_datos", holders: [] } });
prueba("a brand new token says the data is missing", sinDatos.faltantes.some((f) => f.id === "concentracion" && f.razon === "sin_datos"));

// ---- retiros de liquidez ----
const ev = (kind, h, usd, from) => ({ kind, at: hace(h), usd, from, txHash: `${kind}${h}` });
const con = (...events) => leer({ eventos: { events, completo: true } });
prueba("cents of net removal are not a finding", !hallazgo(con(ev("remove", 2, 101.5, "A"), ev("add", 3, 100, "B")), "liquidez_retirada"));
prueba("a real net removal is", hallazgo(con(ev("remove", 2, 3000, "A")), "liquidez_retirada")?.level === "alarma");

const MISMO = "mismo_que_puso_retiro";
prueba("added, then pulled: alarm", hallazgo(con(ev("remove", 1, 9000, "A"), ev("add", 5, 9000, "A")), MISMO)?.level === "alarma");
prueba("pulled, then put back: rebalancing, silent", !hallazgo(con(ev("add", 1, 9000, "A"), ev("remove", 2, 9000, "A"), ev("add", 30, 9000, "A")), MISMO));
prueba("pulled before ever adding: silent", !hallazgo(con(ev("add", 1, 100, "A"), ev("remove", 2, 9000, "A")), MISMO));
prueba("pulled a month ago: silent", !hallazgo(con(ev("remove", 720, 9000, "A"), ev("add", 800, 9000, "A")), MISMO));

// ---- un endpoint caído no tumba la lectura ----
const caido = leer({ eventos: { unavailable: "no_respondio", events: [] }, holders: { unavailable: "no_respondio", holders: [] } });
prueba("an endpoint that does not answer is listed as missing", caido.faltantes.filter((f) => f.razon === "no_respondio").length === 2);

if (fallas) {
  console.error(`\n${fallas} failed`);
  process.exit(1);
}
console.log("\nAnalyst signals ok");
