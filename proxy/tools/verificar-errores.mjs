// Comprueba que los ids de error del proxy son exactamente los que la app sabe
// decir, en las dos direcciones.
//
// Por qué existe. Cuando algo falla, el proxy manda un id y la app escribe la
// frase, igual que con los hallazgos. Un id que la app no conoce no rompe nada:
// se cae al `else` y la persona ve `red_no_soportada` en pantalla en vez de una
// frase. Y una frase escrita para un id que el proxy ya no manda es código
// muerto que parece cobertura. Las dos cosas se descubren con el teléfono en la
// mano, que es tarde. Corre sin red.
//
//   node tools/verificar-errores.mjs

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ERRORES } from "../src/errores.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const TEXTOS_KT = join(AQUI, "..", "..", "app", "src", "main", "java", "com", "la_salida", "ui", "Textos.kt");
const WATCHLIST = join(AQUI, "..", "src", "watchlist.js");
const SERVER = join(AQUI, "..", "src", "server.js");

/** Los ids que la app decide por su cuenta: no los manda nadie. */
const SOLO_DE_LA_APP = new Set([
  "token_corto",
  "sin_billetera_o_pools",
  "sin_watchlist",
  "sin_conexion",
  "firma_rechazada",
  "fallo_billetera",
  "firma_corta",
  "watchlist_firmada",
  "revisando",
]);

/**
 * Ids que se quedan en la frase generica a proposito.
 *
 * `proxy_dijo_que_no` es lo que Api.kt inventa cuando el no del proxy no trae
 * `codigo`: un 502 del hosting mientras reinicia, o una pagina de error que no
 * es JSON. No hay nada concreto que decir, y ensenar el id es lo util.
 */
const GENERICOS_A_PROPOSITO = new Set(["proxy_dijo_que_no"]);

const kt = await readFile(TEXTOS_KT, "utf8");

/** Los ids que Textos.kt sabe decir: las ramas del `when` de mensaje(). */
function idsQueLaAppSabeDecir() {
  const firma = kt.indexOf("fun mensaje(m: Mensaje, idioma: Idioma): String");
  if (firma === -1) return null;
  const abre = kt.indexOf("{", firma);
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
  const ids = new Set();
  // Una rama es `"a" ->` o `"a", "b", "c" ->`. Solo cuentan las que están a la
  // izquierda de una flecha: las comillas del texto de la frase no.
  for (const linea of cuerpo.split("\n")) {
    const flecha = linea.indexOf("->");
    if (flecha === -1) continue;
    const izquierda = linea.slice(0, flecha);
    for (const m of izquierda.matchAll(/"(\w+)"/g)) ids.add(m[1]);
  }
  return ids;
}

/** Los ids que de verdad se nombran en el código del proxy. */
async function idsQueElProxyUsa() {
  // server.js y watchlist.js, no errores.js: ahi estan todos por definicion y
  // lo que se quiere saber es cuales se devuelven de verdad.
  const fuentes = (await readFile(SERVER, "utf8")) + (await readFile(WATCHLIST, "utf8"));
  const usados = new Set();
  for (const id of ERRORES) {
    if (fuentes.includes(`"${id}"`)) usados.add(id);
  }
  return usados;
}

const sabeDecir = idsQueLaAppSabeDecir();
if (!sabeDecir) {
  console.error("Could not find fun mensaje(m: Mensaje, idioma: Idioma) in Textos.kt.");
  process.exit(1);
}
const usados = await idsQueElProxyUsa();

let problemas = 0;
const fila = (id, estado) => {
  console.log(`${id.padEnd(24)}  ${estado}`);
  if (!estado.startsWith("ok")) problemas++;
};

console.log("error id                  status");
console.log("------------------------  ------");

for (const id of ERRORES) {
  if (!usados.has(id)) fila(id, "DECLARED BUT NEVER RETURNED — drop it from ERRORES");
  else if (!sabeDecir.has(id)) fila(id, "ok  (generic sentence)");
  else fila(id, "ok");
}

for (const id of sabeDecir) {
  if (ERRORES.has(id) || SOLO_DE_LA_APP.has(id)) continue;
  fila(id, "Textos.kt WRITES IT AND THE PROXY NEVER SENDS IT");
}

for (const id of SOLO_DE_LA_APP) {
  if (sabeDecir.has(id)) continue;
  if (GENERICOS_A_PROPOSITO.has(id)) fila(id, "ok  (generic sentence)");
  else fila(id, "THE APP RAISES IT AND Textos.kt HAS NO SENTENCE");
}

console.log();
if (problemas) {
  console.error(`${problemas} problem(s).`);
  process.exit(1);
}
console.log("The proxy's error ids and the ones the app can say match.");
