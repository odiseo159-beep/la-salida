// Comprueba la historia de un pool: los regímenes que puede tener, y que los
// nombres de clave que manda el proxy son los que Api.kt lee.
//
// Por qué existe. `verificar-claves.mjs` cuida los `datos` de los hallazgos
// contra Textos.kt, y `verificar-errores.mjs` los ids de error. La historia no
// la cuidaba nadie, y es el sitio donde un desajuste de nombre duele más: la
// app no se cae, simplemente dibuja una sección vacía y la única cosa que esta
// app sabe y la API no desaparece de la pantalla sin un solo error en el log.
//
// Corre sin red y sin disco: las fotos son sintéticas.
//
//   node tools/verificar-historia.mjs

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { historiaDe, MAXIMO_PUNTOS } from "../src/poller.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const API_KT = join(AQUI, "..", "..", "app", "src", "main", "java", "com", "la_salida", "datos", "Api.kt");

const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

const foto = (horas, extra = {}) => ({
  en: horasAtras(horas),
  pool: "P",
  name: "TEST / SOL",
  dex: "pumpswap",
  reserveUsd: 4_245_708,
  priceUsd: 4.51,
  volH24: 259_136,
  h24: { b: 468, s: 439, u: 475 },
  ...extra,
});

const vivo = {
  poolAddress: "P",
  name: "TEST / SOL",
  dex: "pumpswap",
  reserveUsd: 1_996,
  priceUsd: 0.0000021,
  volumeUsd: { h1: 900, h24: 27_650 },
  transactions: { h24: { buyers: 205, sellers: 517, unique_traders: 600 } },
};

let problemas = 0;
const comprobar = (nombre, condicion, visto) => {
  if (condicion) {
    console.log(`${nombre.padEnd(56)}  ok`);
  } else {
    console.log(`${nombre.padEnd(56)}  WRONG: ${visto}`);
    problemas++;
  }
};

// ---- Los regímenes ----

{
  const h = historiaDe([], vivo, { fotografiando: true });
  comprobar(
    "no photos: says why, and sends no points",
    h.razon === "sin_fotos" && h.puntos.length === 0 && Object.keys(h.cambios).length === 0,
    JSON.stringify(h),
  );
}

{
  // Una sola foto YA da historia, porque el último punto es el presente. Si
  // alguien vuelve a exigir dos fotos, un pool recién vigilado se queda mudo
  // media hora larga.
  const h = historiaDe([foto(30)], vivo, { fotografiando: true });
  comprobar(
    "one photo is enough, because now is the last point",
    h.razon === null && h.puntos.length === 2 && h.puntos[1].haceHoras === 0,
    JSON.stringify(h.puntos),
  );
}

{
  const h = historiaDe([foto(97), foto(50), foto(20)], vivo, { fotografiando: true });
  const c = h.cambios;
  comprobar(
    "a real collapse: reserve, price, volume and sellers all move",
    c.reservaUsd?.share < -0.9 && c.precioUsd?.share < -0.9 &&
      c.volumen24?.share < -0.8 && c.shareVendedores24?.salto > 0.1,
    JSON.stringify(c),
  );
  comprobar(
    "share and salto never both appear in one change",
    Object.values(c).every((x) => (x.share === undefined) !== (x.salto === undefined)),
    JSON.stringify(c),
  );
}

{
  // Concentración: la razón de ser del poller. Sin el top10 de AHORA no hay
  // delta, y esa serie es la que no existe en ninguna API.
  const h = historiaDe([foto(40, { top10Billeteras: 0.62 })], vivo, { top10: 0.81, fotografiando: true });
  comprobar(
    "concentration gets a present point and a delta when the key is there",
    Math.abs((h.cambios.top10?.salto ?? 0) - 0.19) < 1e-9,
    JSON.stringify(h.cambios.top10),
  );
  const sinLlave = historiaDe([foto(40, { top10Billeteras: 0.62 })], vivo, { fotografiando: true });
  comprobar(
    "and no delta, instead of a fake one, when there is no key",
    sinLlave.cambios.top10 === undefined && sinLlave.puntos.at(-1).top10 === null,
    JSON.stringify(sinLlave.cambios),
  );
}

{
  // Nadie operando: el porcentaje de vendedores no significa nada y un 0 se
  // leería como "nadie vende", que es lo contrario.
  const quieto = { ...vivo, transactions: { h24: { buyers: 0, sellers: 0, unique_traders: 0 } } };
  const h = historiaDe([foto(10)], quieto, { fotografiando: true });
  comprobar(
    "nobody trading: seller share is null, not zero, and no delta",
    h.puntos.at(-1).shareVendedores24 === null && h.cambios.shareVendedores24 === undefined,
    JSON.stringify(h.puntos.at(-1)),
  );
}

{
  // Origen cero: dividir daría Infinity, que se serializa a null sin avisar.
  const h = historiaDe([foto(10, { reserveUsd: 0 })], vivo, { fotografiando: true });
  comprobar(
    "a change from zero is dropped, not sent as Infinity",
    h.cambios.reservaUsd === undefined,
    JSON.stringify(h.cambios),
  );
}

{
  // El régimen de Railway: el poller cada 30 minutos. Cuatro días son 192
  // fotos, ocho veces el tope. Quedándose con las últimas doce, el derrumbe
  // de cuatro días se leería como "las últimas 6 horas" y casi ningún pool
  // tendría nada que contar. Los puntos se reparten por toda la historia.
  const densas = Array.from({ length: 192 }, (_, i) => foto(96 - i * 0.5));
  const h = historiaDe(densas, vivo, { fotografiando: true });
  comprobar(
    "a dense series still measures from the oldest photo on file",
    h.desdeHoras > 95 && h.desdeHoras < 97,
    `desdeHoras=${h.desdeHoras?.toFixed(1)} (should be ~96, not ~6)`,
  );
  comprobar(
    "and the points are spread across it, not bunched at the end",
    h.puntos.length === MAXIMO_PUNTOS + 1 && h.puntos[1].haceHoras > 80,
    h.puntos.map((p) => Math.round(p.haceHoras)).join(" "),
  );
}

{
  // El caso que encontró el emulador: tres fotos en cuarenta minutos y luego un
  // salto de 67 horas. Repartiendo por posición salían tres barras seguidas
  // diciendo "4 d", media pantalla para un solo momento.
  const apinadas = [foto(97.2), foto(96.8), foto(96.6), foto(29.8)];
  const h = historiaDe(apinadas, vivo, { fotografiando: true });
  const edades = h.puntos.map((p) => Math.round(p.haceHoras));
  comprobar(
    "photos bunched in one moment do not each get a point",
    new Set(edades).size === edades.length,
    edades.join(" "),
  );
  comprobar(
    "and the oldest one is still the point the change is measured from",
    h.desdeHoras > 97 && h.desdeHoras < 98,
    `desdeHoras=${h.desdeHoras?.toFixed(1)}`,
  );
}

{
  // Nadie fotografiando: decirle "ponlo a vigilar" sería mandarlo a firmar
  // una watchlist para nada.
  const h = historiaDe([], vivo, { fotografiando: false });
  comprobar(
    "poller off is its own reason, not the same as an unwatched pool",
    h.razon === "poller_apagado",
    h.razon,
  );
}

{
  const muchas = Array.from({ length: MAXIMO_PUNTOS + 8 }, (_, i) => foto(100 - i * 4));
  const h = historiaDe(muchas, vivo, { fotografiando: true });
  comprobar(
    `never more than ${MAXIMO_PUNTOS} photos plus the present`,
    h.puntos.length === MAXIMO_PUNTOS + 1,
    `${h.puntos.length} points`,
  );
  comprobar(
    "and the points come oldest first",
    h.puntos.every((p, i, a) => i === 0 || p.haceHoras <= a[i - 1].haceHoras),
    h.puntos.map((p) => Math.round(p.haceHoras)).join(" "),
  );
}

// ---- Los nombres de clave, contra Api.kt ----

const kt = await readFile(API_KT, "utf8");
const completa = historiaDe([foto(40, { top10Billeteras: 0.62 })], vivo, { top10: 0.81, fotografiando: true });
const claves = new Set([
  ...Object.keys(completa),
  ...Object.keys(completa.puntos[0]),
  ...Object.keys(completa.cambios.reservaUsd),
  ...Object.keys(completa.cambios.top10),
  ...Object.keys(completa.cambios),
]);
const faltan = [...claves].filter((c) => !kt.includes(`"${c}"`));
comprobar(
  `Api.kt reads all ${claves.size} key names the history sends`,
  faltan.length === 0,
  `missing in Api.kt: ${faltan.join(", ")}`,
);

if (problemas) {
  console.error(`\n${problemas} problem(s).`);
  process.exit(1);
}
console.log("\nThe history's regimes hold and the app reads every key it sends.");
