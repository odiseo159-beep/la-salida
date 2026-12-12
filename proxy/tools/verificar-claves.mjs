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
  salida_vs_volumen: "salidaVsVolumen",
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
    // Las cifras son las de un pool real de la muestra. Lo que prueba este caso
    // no es que el hallazgo salga, sino que CONTRADIGA al anterior: con $50k,
    // salida_vs_pool dice "cabe" (1.2 % de la reserva) en info y
    // salida_vs_volumen dice 19 % del dia en atencion. Sin el segundo, este
    // pool se lee como seguro.
    nombre: "cabe en la reserva pero no en el volumen",
    pool: {
      poolAddress: "P2b", name: "TEST2B / SOL", dex: "raydium", baseToken: "T2B",
      reserveUsd: 4_245_708, volumeUsd: { h24: "259136.632400009" }, createdAt: horasAtras(720),
      transactions: { m5: ventana(50, 50), h1: ventana(200, 200), h6: ventana(800, 800), h24: ventana(3000, 3000) },
    },
    opciones: { posicionUsd: 50_000 },
  },
  {
    nombre: "se apagó",
    pool: {
      poolAddress: "P3", name: "TEST3 / SOL", dex: "pumpswap", baseToken: "T3",
      // El volumen va aquí a propósito: es el único caso donde las 24 h mienten
      // sobre el presente, y por eso es el que cubre la rama `porRitmo` de
      // salida_vs_volumen. Sin él ese camino no se ejercita nunca.
      reserveUsd: 1_500, volumeUsd: { h24: "2000000", h6: "900" }, createdAt: horasAtras(40),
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
console.log("finding                   status");
console.log("------------------------  ------");
for (const id of Object.keys(FUNCION)) {
  const salen = emitidas.get(id);
  const leen = clavesQueLeeLaApp(id);
  if (!salen) {
    console.log(`${id.padEnd(24)}  NO CASE TRIGGERS IT — add one to CASOS`);
    problemas++;
    continue;
  }
  if (!leen) {
    console.log(`${id.padEnd(24)}  COULD NOT FIND ${FUNCION[id]} IN Textos.kt`);
    problemas++;
    continue;
  }
  const faltan = [...leen].filter((k) => !salen.has(k));
  if (faltan.length) {
    console.log(`${id.padEnd(24)}  THE APP READS WHAT NOBODY SENDS: ${faltan.join(", ")}`);
    problemas++;
  } else {
    const sinUsar = [...salen].filter((k) => !leen.has(k));
    console.log(
      `${id.padEnd(24)}  ok${sinUsar.length ? `  (unused: ${sinUsar.join(", ")})` : ""}`,
    );
  }
}

// Que ningún hallazgo quede sin su función de texto.
for (const id of emitidas.keys()) {
  if (!FUNCION[id]) {
    console.log(`${id.padEnd(24)}  THE PROXY SENDS IT AND Textos.kt DOES NOT KNOW IT`);
    problemas++;
  }
}

// Ventanas con campos sueltos. exit.js ya los trata como opcionales —coerciona
// con `Number(x ?? 0)` en dos sitios— y elegirVentana acepta la ventana si la
// muestra alcanza aunque falte un campo. Así que una frase que formatee ese
// campo directo revienta, y `listaDeHoy` llama a lecturaDeSalida pool por pool
// sin try: un throw ahí sale como 502 `fuente_fallo` para la lista entera.
// Los regímenes de `salida_vs_volumen`. El hallazgo divide por un "día", y ese
// día no siempre existe: en un pool de una hora `volume_usd.h24` es una hora, y
// en uno detenido el ritmo reciente es cero. Cada fila fija una de esas
// decisiones para que no se deshaga sola.
const v = (b, s, u) => ({ buys: b, sells: s, buyers: b, sellers: s, unique_traders: u });
const REGIMENES = [
  // Menos de un dia de vida: el denominador es la vida entera del pool, la
  // frase lo dice asi, y no tranquiliza a nadie.
  ["under a day old: measured against its whole life, and never reassures", 1,
    { h24: "30000", h6: "30000" },
    { m5: v(20, 20, 40), h1: v(300, 300, 600), h6: v(300, 300, 600), h24: v(300, 300, 600) },
    (h) => h?.datos?.desdeQueAbrio === true && h.datos.porRitmo === false
      && h.titular.includes("since it opened") && !h.titular.includes("There is room")],
  // El salto por reloj que motivo dejar el `min` a toda edad: estas dos filas
  // son el MISMO pool a las 20 y a las 25 horas, y tienen que dar el mismo
  // nivel y el mismo cociente. Si alguien vuelve a atar el `min` a la edad,
  // una de las dos cambia de nivel y la fila falla.
  ["20 hours old and fading: the 6-hour pace, named honestly", 20,
    { h24: "2000000", h6: "900" },
    { m5: v(0, 0, 0), h1: v(1, 1, 2), h6: v(5, 5, 10), h24: v(20000, 20000, 40000) },
    (h) => h?.datos?.porRitmo === true && h.datos.desdeQueAbrio === true
      && h.level === "alarma" && h.detalle.includes("since it opened")
      && !h.detalle.includes("of the last 24")],
  ["25 hours old and fading: same level, same ratio, day wording", 25,
    { h24: "2000000", h6: "900" },
    { m5: v(0, 0, 0), h1: v(1, 1, 2), h6: v(5, 5, 10), h24: v(20000, 20000, 40000) },
    (h) => h?.datos?.porRitmo === true && h.datos.desdeQueAbrio === false
      && h.level === "alarma" && h.detalle.includes("of the last 24")],
  ["stopped (h6 volume 0): absent at any age, and somebody else speaks", 20,
    { h24: "30000", h6: "0" },
    { m5: v(0, 0, 0), h1: v(0, 0, 0), h6: v(0, 0, 0), h24: v(250, 250, 500) },
    (h, l) => h === undefined && l.hallazgos.some((x) => ["se_apago", "pool_inactivo"].includes(x.id))],
  ["stopped (h6 volume 0): absent, and somebody else speaks", 200, { h24: "80000", h6: "0" },
    { m5: v(0, 0, 0), h1: v(0, 0, 0), h6: v(0, 0, 0), h24: v(250, 250, 500) },
    (h, l) => h === undefined && l.hallazgos.some((x) => ["se_apago", "pool_inactivo"].includes(x.id))],
  ["quiet pool: measured against the 6-hour pace", 40, { h24: "2000000", h6: "900" },
    { m5: v(0, 0, 0), h1: v(1, 1, 2), h6: v(5, 5, 10), h24: v(20000, 20000, 40000) },
    (h) => h?.datos?.porRitmo === true && h.level === "alarma"],
  ["steady pool: measured against the 24 hours", 720, { h24: "259136.63", h6: "151952.75" },
    { m5: v(50, 50, 100), h1: v(200, 200, 400), h6: v(800, 800, 1600), h24: v(3000, 3000, 6000) },
    (h) => h?.datos?.porRitmo === false && h.datos.desdeQueAbrio === false],
  ["exactly a day old: no longer 'since it opened'", 24, { h24: "30000", h6: "7500" },
    { m5: v(20, 20, 40), h1: v(300, 300, 600), h6: v(300, 300, 600), h24: v(1200, 1200, 2400) },
    (h) => h?.datos?.desdeQueAbrio === false && !h.titular.includes("since it opened")],
  // Sin `pool_created_at` no se puede afirmar que el pool sea joven, asi que
  // se lo trata como adulto: es lo que ya hace `detectarApagon` con null.
  ["no creation date: treated as old enough", null, { h24: "30000", h6: "7500" },
    { m5: v(20, 20, 40), h1: v(300, 300, 600), h6: v(300, 300, 600), h24: v(1200, 1200, 2400) },
    (h) => h?.datos?.desdeQueAbrio === false && h.datos.edadHoras === null],
  ["no h6 field: falls back to the 24 hours", 720, { h24: "259136.63" },
    { m5: v(50, 50, 100), h1: v(200, 200, 400), h6: v(800, 800, 1600), h24: v(3000, 3000, 6000) },
    (h) => h?.datos?.porRitmo === false],
];

// El reloj no cambia el nivel. Las dos lecturas de abajo son el MISMO pool a
// las 20 y a las 25 horas: mismos volumenes, mismas operaciones, misma salida.
// Lo unico que puede cambiar entre ellas son las palabras. Si alguien vuelve a
// atar el `min` del denominador a la edad, el nivel salta y esto falla.
{
  const mismoPool = (edad) => ({
    poolAddress: "R", name: "TEST / SOL", dex: "raydium", baseToken: "T",
    reserveUsd: 4_000_000, volumeUsd: { h24: "2000000", h6: "900" },
    createdAt: horasAtras(edad),
    transactions: { m5: v(0, 0, 0), h1: v(1, 1, 2), h6: v(5, 5, 10), h24: v(20000, 20000, 40000) },
  });
  const lee = (edad) => lecturaDeSalida(mismoPool(edad), { posicionUsd: 50_000 })
    .hallazgos.find((x) => x.id === "salida_vs_volumen");
  const joven = lee(20);
  const adulto = lee(25);
  const igual = joven && adulto && joven.level === adulto.level && joven.valor === adulto.valor;
  if (igual) {
    console.log("the clock alone changes no level and no ratio".padEnd(52) + "  ok");
  } else {
    console.log("the clock alone changes no level and no ratio".padEnd(52) +
      `  BROKEN: 20h ${joven?.level}/${joven?.valor} vs 25h ${adulto?.level}/${adulto?.valor}`);
    problemas++;
  }
}

for (const [nombre, edad, volumeUsd, transactions, cumple] of REGIMENES) {
  const pool = {
    poolAddress: "R", name: "TEST / SOL", dex: "raydium", baseToken: "T",
    reserveUsd: 4_000_000, volumeUsd,
    createdAt: edad === null ? null : horasAtras(edad), transactions,
  };
  const lectura = lecturaDeSalida(pool, { posicionUsd: 50_000 });
  const h = lectura.hallazgos.find((x) => x.id === "salida_vs_volumen");
  if (cumple(h, lectura)) {
    console.log(`${nombre.padEnd(52)}  ok`);
  } else {
    console.log(`${nombre.padEnd(52)}  WRONG REGIME: ${h ? `${h.level} porRitmo=${h.datos.porRitmo}` : "absent"}`);
    problemas++;
  }
}

const VENTANAS_ROTAS = [
  ["sellers null, buyers present", {
    m5: { buys: 30, buyers: 30, sellers: null }, h1: { buys: 60, buyers: 60, sellers: null },
    h6: { buys: 300, buyers: 300, sellers: null }, h24: { buys: 1000, buyers: 1000, sellers: null },
  }],
  ["only unique_traders", {
    m5: { unique_traders: 40 }, h1: { unique_traders: 90 },
    h6: { unique_traders: 400 }, h24: { unique_traders: 1200 },
  }],
  ["transactions empty", {}],
  ["no transactions", undefined],
];

for (const [nombre, tx] of VENTANAS_ROTAS) {
  const pool = {
    poolAddress: "P", name: "TEST / SOL", dex: "pumpswap", baseToken: "T",
    reserveUsd: 20_000, createdAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
    transactions: tx,
  };
  try {
    const l = lecturaDeSalida(pool, { posicionUsd: 2_000 });
    for (const h of l.hallazgos) String(h.titular ?? "") + String(h.detalle ?? "");
    console.log(`${nombre.padEnd(24)}  ok  (ragged window)`);
  } catch (err) {
    console.log(`${nombre.padEnd(24)}  A RAGGED WINDOW THREW: ${err.message}`);
    problemas++;
  }
}

console.log();
if (problemas) {
  console.error(`${problemas} problem(s).`);
  process.exit(1);
}
console.log("The proxy's keys and the ones the app reads match.");
