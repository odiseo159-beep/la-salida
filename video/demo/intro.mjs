// La entrada del video: el logo que se arma, centrado, antes de todo lo demás.
//
//   node construir.mjs && node intro.mjs
//   npx --yes hyperframes@0.8.81 render -c intro.html -o renders/intro.mp4 && rm intro.html
//
// intro.html se borra después de renderizar: si queda junto a index.html, hyperframes ve dos
// composiciones raíz y el check falla.
//
// No es otra composición escrita a mano: toma index.html, deja solo la escena del cierre
// (el logo que se arma) con su fondo y sus efectos, la corre al segundo 0 y le quita las
// líneas de abajo. Así la entrada y el cierre son el mismo logo, el mismo fondo y la misma
// animación, y un cambio en construir.mjs llega a los dos.

import { readFileSync, writeFileSync } from "node:fs";

const DUR = 3.6;
const html = readFileSync("index.html", "utf8");

const escenas = [...html.matchAll(/  <section class="mf-scene"[\s\S]*?<\/section>\n/g)];
if (escenas.length < 2) throw new Error("no encontré las escenas en index.html");
const cierre = escenas[escenas.length - 1];
const t0 = Number(/data-in="([\d.]+)"/.exec(cierre[0])[1]);

let escena = cierre[0]
  // fuera lo que sigue al lema: repo, APK, autor, redes y atribución
  .replace(/\s*<p class="donde[\s\S]*?<\/p>/, "")
  .replace(/\s*<p class="apk[\s\S]*?<\/p>/, "")
  .replace(/\s*<p class="autor[\s\S]*?<\/p>/, "")
  .replace(/\s*<p class="redes[\s\S]*?<\/p>/, "")
  .replace(/\s*<span class="atrib-fin[\s\S]*?<\/span>/, "")
  // los tiempos, corridos para que la escena empiece en 0
  .replace(/data-(in|out|t0)="([\d.]+)"/g, (_, k, v) => `data-${k}="${+(Number(v) - t0).toFixed(3)}"`)
  .replace(/data-out="[\d.]+"/, `data-out="${DUR}"`);

const inicio = escenas[0].index;
const fin = cierre.index + cierre[0].length;
let salida = html.slice(0, inicio) + escena + html.slice(fin);
salida = salida.replace(/(<div id="root"[^>]*data-duration=")[\d.]+"/, `$1${DUR}"`);
if (/<video/.test(salida.slice(inicio, inicio + escena.length))) throw new Error("quedó un video en la entrada");

writeFileSync("intro.html", salida);
console.log(`intro.html escrito · ${DUR}s · escena del cierre corrida ${t0}s`);
