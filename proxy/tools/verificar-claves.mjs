// Comprueba que las claves de `datos` que manda cada hallazgo son exactamente
// las que la app lee en Textos.kt.
//
// Por qué existe: un desajuste de nombre no hace fallar nada. El proxy manda
// `netoUsd`, la app lee `neto`, y en la pantalla sale un guion. Es la clase de
// error que llega hasta el juez. Así que se verifica con pools sintéticos que
// disparan TODOS los hallazgos, incluidos los que dependen de la llave Analyst,
// y corre sin red.
//
//   node tools/verificar-claves.mjs

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lecturaDeSalida } from "../src/exit.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const TEXTOS_KT = join(AQUI, "..", "..", "app", "src", "main", "java", "com", "la_salida", "ui", "Textos.kt");

// Nombre de la función de Textos.kt que arma cada hallazgo.
const FUNCION = {
  salida_vs_pool: "salidaVsPool",
  tamano_pool: "tamanoPool",
  se_apago: "seApago",
  pool_inactivo: "poolInactivo",
  presion_de_venta: "presionDeVenta",
  edad_del_pool: "edadDelPool",
  liquidez_retirada: "liquidezRetirada",
  mismo_que_puso_retiro: "mismoQuePuso",
  concentracion: "concentracion",
};

const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const ventana = (buyers, sellers) => ({
  buys: buyers,
  sells: sellers,
  buyers,
  sellers,
  unique_traders: buyers + sellers,
});

// Cada caso está armado para disparar un hallazgo concreto.
const CASOS = [
  {
    nombre: "salida grande y presión de venta",
    pool: {
      poolAddress: "P1", name: "TEST / SOL", dex: "pumpswap", baseToken: "T1",
      reserveUsd: 10_000, createdAt: horasAtras(300),
      transactions: { m5: ventana(10, 90), h1: ventana(100, 200), h6: ventana(400, 600), h24: ventana(2000, 2000) },
    },
    opciones: { posicionUsd: 5_000 },
  },
  {
    nombre: "sin tamaño de posición",
    pool: {
      poolAddress: "P2", name: "TEST2 / SOL", dex: "orca", baseToken: "T2",
      reserveUsd: 500_000, createdAt: horasAtras(300),
      transactions: { m5: ventana(50, 50), h1: ventana(200, 200), h6: ventana(800, 800), h24: ventana(3000, 3000) },
    },
    opciones: {},
  },
  {
    nombre: "se apagó",
    pool: {
      poolAddress: "P3", name: "TEST3 / SOL", dex: "pumpswap", baseToken: "T3",
      reserveUsd: 1_500, createdAt: horasAtras(40),
      transactions: { m5: ventana(0, 0), h1: ventana(0, 0), h6: ventana(5, 5), h24: ventana(20000, 20000) },
    },
    opciones: { posicionUsd: 100 },
  },
  {
    nombre: "pool inactivo",
    pool: {
      poolAddress: "P4", name: "TEST4 / SOL", dex: "pumpswap", baseToken: "T4",
      reserveUsd: 900, createdAt: horasAtras(100),
      transactions: { m5: ventana(0, 0), h1: ventana(1, 0), h6: ventana(2, 1), h24: ventana(5, 4) },
    },
    opciones: { posicionUsd: 10 },
  },
  {
    nombre: "pool recién nacido",
    pool: {
      poolAddress: "P5", name: "TEST5 / SOL", dex: "pumpswap", baseToken: "T5",
      reserveUsd: 50_000, createdAt: horasAtras(3),
      transactions: { m5: ventana(60, 40), h1: ventana(300, 200), h6: ventana(900, 600), h24: ventana(1000, 700) },
    },
    opciones: { posicionUsd: 100 },
  },
  {
    nombre: "liquidez retirada, rug y concentración (lo que da la llave)",
    pool: {
      poolAddress: "P6", name: "TEST6 / SOL", dex: "pumpswap", baseToken: "T6",
      reserveUsd: 20_000, createdAt: horasAtras(200),
      transactions: { m5: ventana(30, 30), h1: ventana(150, 150), h6: ventana(600, 600), h24: ventana(2400, 2400) },
    },
    opciones: {
      posicionUsd: 100,
      eventos: {
        completo: true,
        events: [
          { kind: "add", at: horasAtras(100), usd: 30_000, txHash: "ADD1", from: "WALLET_A" },
          { kind: "remove", at: horasAtras(5), usd: 12_000, txHash: "REM1", from: "WALLET_A" },
          { kind: "add", at: horasAtras(6), usd: 1_000, txHash: "ADD2", from: "WALLET_B" },
        ],
      },
      holders: {
        holders: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, percentage: "6.0" })),
      },
    },
  },
];

const kt = await readFile(TEXTOS_KT, "utf8");

/**
 * Las claves que Textos.kt lee dentro de la función de un hallazgo.
 * El cuerpo se delimita contando llaves desde la firma: anclar el final a una
 * indentación concreta se rompe en cuanto alguien reformatea el archivo.
 */
function clavesQueLeeLaApp(idHallazgo) {
  const fn = FUNCION[idHallazgo];
  if (!fn) return null;
  const firma = kt.indexOf(`private fun ${fn}(`);
  if (firma === -1) return null;
  const abre = kt.indexOf("{", firma);
  if (abre === -1) return null;

  let profundidad = 0;
  let cierra = -1;
  for (let i = abre; i < kt.length; i++) {
    if (kt[i] === "{") profundidad++;
    else if (kt[i] === "}") {
      profundidad--;
      if (profundidad === 0) {
        cierra = i;
        break;
      }
    }
  }
  if (cierra === -1) return null;

  const cuerpo = kt.slice(abre, cierra);
  const claves = new Set();
  for (const x of cuerpo.matchAll(/(?:dbl|lng|str)\("(\w+)"\)/g)) claves.add(x[1]);
  for (const x of cuerpo.matchAll(/datos\["(\w+)"\]/g)) claves.add(x[1]);
  return claves;
}

const emitidas = new Map();
for (const caso of CASOS) {
  for (const h of lecturaDeSalida(caso.pool, caso.opciones).hallazgos) {
    if (!emitidas.has(h.id)) emitidas.set(h.id, new Set());
    for (const k of Object.keys(h.datos ?? {})) emitidas.get(h.id).add(k);
  }
}

let problemas = 0;
console.log("hallazgo                  estado");
console.log("------------------------  ------");
for (const id of Object.keys(FUNCION)) {
  const salen = emitidas.get(id);
  const leen = clavesQueLeeLaApp(id);
  if (!salen) {
    console.log(`${id.padEnd(24)}  NINGÚN CASO LO DISPARA — agrega uno a CASOS`);
    problemas++;
    continue;
  }
  if (!leen) {
    console.log(`${id.padEnd(24)}  NO ENCONTRÉ ${FUNCION[id]} en Textos.kt`);
    problemas++;
    continue;
  }
  const faltan = [...leen].filter((k) => !salen.has(k));
  if (faltan.length) {
    console.log(`${id.padEnd(24)}  LA APP LEE LO QUE NADIE MANDA: ${faltan.join(", ")}`);
    problemas++;
  } else {
    const sinUsar = [...salen].filter((k) => !leen.has(k));
    console.log(
      `${id.padEnd(24)}  ok${sinUsar.length ? `  (sin usar: ${sinUsar.join(", ")})` : ""}`,
    );
  }
}

// Que ningún hallazgo quede sin su función de texto.
for (const id of emitidas.keys()) {
  if (!FUNCION[id]) {
    console.log(`${id.padEnd(24)}  EL PROXY LO MANDA Y Textos.kt NO LO CONOCE`);
    problemas++;
  }
}

console.log();
if (problemas) {
  console.error(`${problemas} problema(s).`);
  process.exit(1);
}
console.log("Las claves del proxy y las que lee la app coinciden.");
