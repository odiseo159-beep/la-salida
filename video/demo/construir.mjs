// Genera index.html a partir de las capturas reales del proxy.
//
// POR QUÉ existe este archivo en vez de escribir el HTML a mano: el plan (§4) prohíbe teclear
// cifras y, sobre todo, prohíbe teclear la línea de atribución. La guía de CoinGecko no deja
// atribuirle datos que vinieron de otro proveedor, y hoy, sin llave Analyst, los datos vienen
// del espejo público de GeckoTerminal. Quien sabe por dónde salieron de verdad es el proxy, así
// que la cadena se copia de su respuesta, textual.
//
// Las frases en inglés son las MISMAS que arma la app (ui/Textos.kt), portadas aquí tal cual.
// Si el video dijera las cosas con otras palabras que la pantalla grabada, se notaría.
//
// Al volver a capturar (el día de la grabación):
//   node construir.mjs
//
// NO editar index.html a mano: este script lo pisa.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

// Windows mete un BOM en cuanto una captura pasa por PowerShell en vez de por
// curl.exe. Un BOM invisible rompe JSON.parse y cuela un carácter fantasma al
// principio de la primera línea de la terminal. Se quita al leer, siempre.
const leer = (ruta) => readFileSync(ruta, "utf8").replace(/^\uFEFF/, "");

const exit = JSON.parse(leer("datos/captura-exit.json"));
const lista = JSON.parse(leer("datos/captura-lista.json"));

// La terminal del bloque G muestra la salida REAL, guardada de una corrida de verdad.
// Si aquí se escribieran líneas inventadas, un juez que clone vería otra cosa.
const salidaServidor = leer("datos/salida-servidor.txt").trimEnd().split(/\r?\n/);
const salidaCurl = leer("datos/salida-curl.txt").trim();

// ---------- formato, portado de ui/Textos.kt ----------

const pct = (v) => (v < 0.01 ? `${(v * 100).toFixed(2)}%` : `${(v * 100).toFixed(1)}%`);
const usd = (v) =>
  v == null ? "—"
  : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M`
  : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k`
  : `$${v.toFixed(2)}`;
const miles = (v) => Number(v).toLocaleString("en-US");
// Mismo redondeo que `vivido()` en el proxy y en Textos.kt.
const unidad = (n, palabra) => `${n} ${palabra}${n === 1 ? "" : "s"}`;
const vivido = (horas) =>
  horas * 3600 < 30 ? "less than a minute"
    : horas < 1 ? unidad(Math.round(horas * 60), "minute")
      : horas < 48 ? unidad(Math.round(horas), "hour")
        : unidad(Math.round(horas / 24), "day");
const ventana = (c) => ({ m5: "5 minutes", m15: "15 minutes", m30: "30 minutes", h1: "1 hour", h6: "6 hours", h24: "24 hours" }[c] ?? c);

// Los mismos textos que la app muestra en inglés.
const TEXTO = {
  presion_de_venta(h) {
    const { shareCorto: c = 0, shareLargo: l = 0, vendedoresCorto: vc, compradoresCorto: cc, ventanaCorta } = h.datos;
    const v = ventana(ventanaCorta);
    const salto = c - l >= 0.1;
    return {
      titular: salto ? `Sellers went from ${pct(l)} to ${pct(c)} over ${v}.`
        : h.level === "info" ? (c < 0.45
          ? `Buyers outnumber sellers: ${pct(c)} selling.`
          : `Sellers and buyers are even: ${pct(c)} selling.`)
        : `${pct(c)} of those moving are selling.`,
      detalle: `Over ${v}: ${miles(vc)} unique sellers against ${miles(cc)} buyers.`,
    };
  },
  tamano_pool: (h) => ({
    titular: `The pool holds ${usd(h.datos.reservaUsd)}.`,
    detalle: "Tell us how much you want out and we'll tell you what share of the pool that is.",
  }),
  salida_vs_pool: (h) => ({
    titular: h.level === "info"
      ? `Your exit is ${pct(h.datos.share ?? 0)} of the pool. It fits.`
      : `Your exit is ${pct(h.datos.share ?? 0)} of the entire pool.`,
    detalle: `You want to take out ${usd(h.datos.posicionUsd)} from a pool holding ${usd(h.datos.reservaUsd)} in all.`,
  }),
  // La reserva dice si cabes; esto dice si hay con quien. `porRitmo` avisa que
  // el dia se midio contra las ultimas 6 horas y no contra las 24, porque era
  // menor: si no se dice, la cifra contradice a se_apago sin explicar por que.
  salida_vs_volumen: (h) => {
    const share = h.datos.share ?? 0;
    const porRitmo = h.datos.porRitmo === true;
    const desdeQueAbrio = h.datos.desdeQueAbrio === true;
    const vidaEntera = desdeQueAbrio && !porRitmo;
    const cuanto = vivido(h.datos.edadHoras ?? 0);
    return {
      titular: vidaEntera
        ? share >= 1
          ? "Your exit is more than this pool has traded since it opened."
          : `Your exit is ${pct(share)} of everything this pool has traded since it opened.`
        : share >= 1
          ? "Your exit is more than this pool trades in a day."
          : h.level === "info" && !desdeQueAbrio
            ? `Your exit is ${pct(share)} of a day's trading. There is room.`
            : `Your exit is ${pct(share)} of everything this pool trades in a day.`,
      detalle: porRitmo
        ? desdeQueAbrio
          ? `You want ${usd(h.datos.posicionUsd)} out of a pool trading at ${usd(h.datos.volumenDia)} a day — the pace of the last 6 hours, not the ${usd(h.datos.volumen24)} it has traded since it opened ${cuanto} ago.`
          : `You want ${usd(h.datos.posicionUsd)} out of a pool trading at ${usd(h.datos.volumenDia)} a day — the pace of the last 6 hours, not the ${usd(h.datos.volumen24)} of the last 24.`
        : desdeQueAbrio
          ? `You want ${usd(h.datos.posicionUsd)} out of a pool that has traded ${usd(h.datos.volumenDia)} since it opened ${cuanto} ago. Less than a day old: there is no full day to compare it against.`
          : `You want ${usd(h.datos.posicionUsd)} out of a pool that moved ${usd(h.datos.volumenDia)} in 24 hours.`,
    };
  },
  se_apago(h) {
    const { operaciones24: o24, operaciones6: o6, esperadas6: esp } = h.datos;
    const muerto = h.level === "alarma";
    return {
      titular: muerto
        ? `This pool went quiet: ${miles(o24)} trades in 24 hours and ${miles(o6)} in the last 6.`
        : `Activity is falling: ${miles(o6)} trades in 6 hours against the ${miles(esp)} the day's pace implies.`,
      detalle: muerto
        ? "The 24-hour volume you see says nothing about whether you can get out today."
        : "It still trades, just slower than a few hours ago.",
    };
  },
  pool_inactivo: (h) => ({
    titular: h.datos.participantes24 === 0
      ? "Nobody traded this pool in 24 hours."
      : `Only ${miles(h.datos.participantes24)} wallets traded this pool in 24 hours.`,
    detalle: "A pool that barely moves is a pool that is hard to leave: there is nobody to buy from you.",
  }),
  liquidez_retirada: (h) => ({
    titular: `${usd(h.datos.netoUsd)} of liquidity was removed, net, in 24 hours.`,
    detalle: "Removed minus added, over the last 24 hours.",
  }),
  mismo_que_puso_retiro: (h) => ({
    titular: "The same wallet that added the liquidity took it out.",
    detalle: `It removed ${usd(h.datos.usd)}, which is ${pct(h.datos.share ?? 0)} of what the pool holds today.`,
  }),
  concentracion: (h) => ({
    titular: `The 10 largest wallets hold ${pct(h.datos.top10 ?? 0)} of the supply.`,
    detalle: h.level === "info" ? "Not counting the pools. The supply is spread out." : "Not counting the pools. If one of them sells, you are leaving behind it.",
  }),
  edad_del_pool(h) {
    const horas = h.datos.horas ?? 0;
    const cuanto = vivido(horas);
    return {
      titular: horas < 1 ? `The pool was born ${cuanto} ago.` : `The pool is ${cuanto} old.`,
      detalle: h.level === "atencion"
        ? "A pool under a day old has no history to compare it against."
        : "There is enough history to compare.",
    };
  },
};

const NIVEL_COLOR = { alarma: "var(--alarma)", atencion: "var(--atencion)", info: "var(--apagado)" };
const NIVEL_ETIQUETA = { alarma: "ALARM", atencion: "WATCH", info: "INFO" };

// Los nombres cortos en inglés son los de la app (Textos.enUnaLinea). Los ids del proxy están
// en castellano y no pueden salir en pantalla en un video en inglés.
const EN_UNA_LINEA = {
  se_apago: "the pool went quiet",
  pool_inactivo: "almost nobody trades it",
  salida_vs_pool: "your exit is large for this pool",
  salida_vs_volumen: "your exit is large for what trades",
  presion_de_venta: "sellers got ahead",
  liquidez_retirada: "liquidity was pulled",
  mismo_que_puso_retiro: "whoever added the liquidity pulled it",
  concentracion: "holdings are concentrated",
  edad_del_pool: "the pool is very new",
  tamano_pool: "the pool is small",
};
const POR_QUE_FALTA = {
  sin_llave: "need an Analyst key",
  dex_no_cubierto: "are not covered on this DEX",
  no_en_lote: "are not read in the batch",
};
const POR_QUE_FALTA_SING = {
  sin_llave: "needs an Analyst key",
  dex_no_cubierto: "is not covered on this DEX",
  no_en_lote: "is not read in the batch",
};
const CUANTOS = ["No", "One", "Two", "Three", "Four", "Five"];

// ---------- lo que el video va a decir, sacado de la captura ----------

// Las tres fichas del inserto C: el hallazgo que manda primero, después los otros dos.
const orden = [...exit.hallazgos].sort((a, b) =>
  ({ alarma: 0, atencion: 1, info: 2 }[a.level] - { alarma: 0, atencion: 1, info: 2 }[b.level]));
const fichas = orden.slice(0, 3).map((h) => {
  // Un id que no sepamos decir en inglés NO sale al video con su nombre en castellano:
  // es preferible que la generación falle y se vea, a que un juez lea "presion_de_venta".
  if (!TEXTO[h.id]) throw new Error(`No sé decir "${h.id}" en inglés. Pórtalo de ui/Textos.kt.`);
  const t = TEXTO[h.id](h);
  return { id: h.id, nivel: h.level, titular: t.titular, endpoint: h.fuente.endpoint, campos: h.fuente.campos };
});

// Lo que la app dice que NO pudo leer, y por qué. Entra al video a propósito: una app que
// nombra sus huecos es más creíble que una que los tapa.
const faltantes = exit.faltantes ?? [];
// Lo que falta se nombra como revisión, no como hallazgo: "liquidity was pulled" junto a
// "not covered" se leía como si alguien hubiera retirado liquidez.
const EN_REVISION = {
  liquidez_retirada: "liquidity removals",
  mismo_que_puso_retiro: "who pulled the liquidity",
  concentracion: "holder concentration",
};
const faltanNombres = faltantes.map((f) => EN_REVISION[f.id] ?? EN_UNA_LINEA[f.id] ?? f.id);
const razonUnica = [...new Set(faltantes.map((f) => f.razon))];
// Corta a propósito: en el pie del inserto solo hay sitio para una línea que se alcance a
// leer. Dice cuántos faltan, por qué, y cuáles.
const unaSola = faltantes.length === 1;
// Con la llave Analyst puesta no falta nada: el pie dice entonces qué añade esa llave.
const ANALYST_FRASE = "The Analyst endpoints add two checks: whether liquidity was pulled, and how concentrated holdings are, without counting pools as wallets.";
const faltanFrase = faltantes.length === 0 ? ANALYST_FRASE
  : `${CUANTOS[faltantes.length] ?? faltantes.length} more ${unaSola ? "check" : "checks"} ${
      unaSola ? POR_QUE_FALTA_SING[razonUnica[0]] ?? "could not be read"
              : POR_QUE_FALTA[razonUnica[0]] ?? "could not be read"
    }: ${faltanNombres.join(", ")}.`;

// El reparto de DEX de la lista de hoy: cuántos de los pools en tendencia están en un DEX
// donde la API sí da eventos de liquidez.
const DEX_CON_EVENTOS = new Set(["pumpswap", "meteora-damm-v2"]);
const pools = lista.pools ?? [];
const conEventos = pools.filter((p) => DEX_CON_EVENTOS.has(p.pool?.dex ?? "")).length;

// La atribución: textual, de la respuesta del proxy. Nunca escrita a mano.
const atrib = exit.atribucion?.texto ?? lista.atribucion?.texto;
if (!atrib) throw new Error("La captura no trae atribución. No se genera el video sin ella.");

// La fecha de la captura va junto a las cifras: "15 de 20" sin fecha no se puede comprobar.
const medidoEn = exit.medidoEn ?? lista.medidoEn;
const fechaCorta = new Date(medidoEn).toISOString().slice(0, 16).replace("T", " ") + " UTC";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- los bloques, en segundos ----------

const B = {
  A: { in: 0, out: 14 },
  B: { in: 14, out: 29 },
  C: { in: 29, out: 54 },
  D: { in: 54, out: 88 },
  E: { in: 88, out: 114 },
  S: { in: 114, out: 129 },  // lo propio de Seeker: SKR y Genesis Token
  F: { in: 129, out: 153 },
  G: { in: 153, out: 171 },
  H: { in: 171, out: 180 },
};
const DUR = B.H.out;

// La grabación del teléfono (emulador con Fake Wallet), recortada por bloque en clips/.
// Cada clip dura exactamente lo que su bloque: ver clips/LEEME.md.
// ZOOM: [t local al clip, escala, origen x %, origen y %]. Se acerca el teléfono entero, no la
// pantalla: el marco crece desde su borde izquierdo y la columna de texto se corre a la derecha. Las posiciones salen de mirar
// los clips cuadro por cuadro (snapshots/); si se vuelve a grabar una toma, se rehacen.
const ZOOM = {
  a: [[0, 1, 0, 40], [5.8, 1.05, 0, 40]],
  b: [[0, 1, 0, 6], [10.8, 1, 0, 6], [11.5, 1.6, 0, 6], [15, 1.6, 0, 6]],
  d: [[0, 1, 0, 10], [4.6, 1, 0, 10], [5.3, 1.55, 0, 10], [8.0, 1.55, 0, 10], [8.6, 1, 0, 10],
      [12.2, 1, 0, 3], [12.9, 1.6, 0, 3], [15.4, 1.6, 0, 3], [16.0, 1, 0, 3],
      [23.4, 1, 0, 94], [24.0, 1.5, 0, 94], [25.4, 1.5, 0, 94], [26.0, 1, 0, 94],
      [27.7, 1, 0, 10], [28.3, 1.5, 0, 10], [31.4, 1.5, 0, 10], [32.0, 1, 0, 88],
      [32.6, 1.5, 0, 88], [34, 1.5, 0, 88]],
  // s: la tarjeta Seeker (local 1.3–3.4), la salida de SKR (3.4), la firma (7.9) y el aviso (10.9).
  s: [[0, 1, 0, 30], [1.3, 1, 0, 30], [1.9, 1.5, 0, 28], [3.0, 1.5, 0, 28], [3.4, 1, 0, 10],
      [3.9, 1.5, 0, 10], [7.4, 1.5, 0, 10], [7.9, 1, 0, 10], [10.6, 1, 0, 3], [11.2, 1.6, 0, 3], [15, 1.6, 0, 3]],
  e: [[0, 1, 0, 3], [0.6, 1, 0, 3], [1.2, 1.6, 0, 3], [4.4, 1.6, 0, 3], [5.0, 1, 0, 30],
      [6.2, 1, 0, 30], [6.9, 1.5, 0, 30], [16.4, 1.5, 0, 30], [17.2, 1, 0, 30], [26, 1, 0, 30]],  // quieto al final: ahí corta el silencio
};
// Cada video sigue medio segundo más allá de su escena: la cortina de salida dura un par de
// cuadros más que el bloque, y si el video ya terminó el teléfono se ve en blanco. Los clips
// traen 0,6 s del último cuadro repetido para eso.
const COLA = 0.5;
const telefono = (clip, b) => `
      <div class="tel">
        <div class="tel-z" data-t0="${b.in}" data-dur="${b.out - b.in}" data-zoom-kf='${JSON.stringify(ZOOM[clip])}'>
          <video id="v-${clip}" src="clips/${clip}.mp4" data-start="${b.in}" data-duration="${b.out - b.in + COLA}"
                 data-track-index="1" muted playsinline></video>
        </div>
      </div>`;

// Texto con ritmo: cada palabra sube por su propia máscara, una detrás de otra.
const palabras = (texto, t0, paso = 0.075) => texto.split(" ").map((w, i) =>
  `<span class="w" data-in="${(t0 + i * paso).toFixed(2)}">${esc(w)}</span>`).join(" ");
// Subrayado amarillo de marca: se barre después de que la frase ya está en su sitio.
const marcado = (html, t) => `<span class="marca" data-marca="${t}">${html}</span>`;

// La apertura: la cifra de venta del pool del inserto, la misma que dice la ficha de alarma.
const presion = exit.hallazgos.find((h) => h.id === "presion_de_venta");
if (!presion) throw new Error("La apertura necesita presion_de_venta en la captura.");
const ventaPct = presion.datos.shareCorto * 100;
const ventanaApertura = { m5: "last 5 minutes", m15: "last 15 minutes", m30: "last 30 minutes", h1: "last hour", h6: "last 6 hours", h24: "last 24 hours" }[presion.datos.ventanaCorta] ?? ventana(presion.datos.ventanaCorta);
// La apertura en cuatro golpes: el dolor dicho, el dolor medido, la pregunta.
const A1 = 0, A2 = 3.8, A3 = 7.6, A4 = 12;
const ventaDetalle = `${presion.datos.vendedoresCorto} sellers · ${presion.datos.compradoresCorto} buyers in the ${ventanaApertura}`;
const ventaBase = `Over 24 hours it was ${(presion.datos.shareLargo * 100).toFixed(1)}%`;
if (presion.datos.ventanaLarga !== "h24") throw new Error("La apertura dice 24 horas: revisa ventanaLarga.");

// El fondo: los pools de la lista, cada uno un haz de fibras. El grosor sale de su liquidez y
// el color de su nivel. El del inserto se enciende cuando aparece su cifra.
const FONDO = {
  pools: pools.map((p) => ({ r: p.pool.reserveUsd, nivel: p.nivel, hi: p.pool.address === exit.pool.address ? 1 : 0 })),
  a2: [A2, A3], a3: [A3, A4], fuerte: B.A.out,
};

// Hueco de grabación: imposible de confundir con metraje. Ya no se usa; queda por si una
// toma se vuelve a grabar y hay que marcar su sitio mientras tanto.
const hueco = (toma, que) => `
      <div class="hueco">
        <div class="hueco-marco">
          <span class="hueco-tag mono" data-leer="no">PHONE CAPTURE</span>
          <span class="hueco-toma mono" data-leer="no">${esc(toma)}</span>
          <span class="hueco-que" data-leer="no">${esc(que)}</span>
        </div>
      </div>`;

const ficha = (f, i, t0) => `
        <div class="ficha" data-in="${t0}" data-out="${B.C.out}">
          <div class="ficha-cab">
            <span class="pip" style="background:${NIVEL_COLOR[f.nivel]}"></span>
            <span class="mono nivel" style="color:${NIVEL_COLOR[f.nivel]}" data-leer="no">${NIVEL_ETIQUETA[f.nivel]}</span>
          </div>
          <p class="ficha-dice">${esc(f.titular)}</p>
          <div class="ficha-src">
            <span class="mono ruta" data-leer="no">${esc(f.endpoint)}</span>
            <span class="mono campos" data-leer="no">${f.campos.map(esc).join("  ·  ")}</span>
          </div>
        </div>`;

// El bloque G: lo que se teclea es lo que documenta el README; lo que responde sale de
// datos/salida-*.txt, guardado de una corrida real. Nada de salida inventada.
//
// El panel .term mide 1620 px con box-sizing: border-box, o sea 1514 px de contenido
// entre los 52 px de padding. IBM Plex Mono a 32 px avanza 19,2 px (600 de 1000) por carácter: caben
// 78. Lo que no quepa se recorta aquí, nunca contra el borde del panel: una línea que
// se corta sola contra el borde parece texto escondido, y este bloque existe para que
// el juez vea TODO lo que el servidor contesta.
const COLUMNAS_TERMINAL = 78;
const cabe = (texto, sangria = 0) => {
  const ancho = texto.length + sangria;
  if (ancho > COLUMNAS_TERMINAL) {
    throw new Error(
      `Esta línea de terminal no cabe (${ancho} de ${COLUMNAS_TERMINAL}): ${texto}`,
    );
  }
  return texto;
};
// El "$ " del principio ocupa dos columnas: cuentan para el ancho.
const cmd = (t, texto) => `
      <div class="l mono" data-in="${t}"><span class="p">$</span> <span class="c">${esc(cabe(texto, 2))}</span></div>`;
const out = (t, texto) => `
      <div class="l mono o" data-in="${t}" data-leer="no">${esc(cabe(texto))}</div>`;

let tT = B.G.in + 1;
let lineasTerminal = cmd(tT, "git clone https://github.com/odiseo159-beep/la-salida");
tT += 1.6;
lineasTerminal += cmd(tT, "cd la-salida/proxy && node src/server.js");
for (const linea of salidaServidor) { tT += 0.45; lineasTerminal += out(tT, linea); }
tT += 1.5;
lineasTerminal += cmd(tT, "curl localhost:8787/v1/lista");
tT += 1.3;
lineasTerminal += out(tT, salidaCurl.slice(0, COLUMNAS_TERMINAL - 4) + " ...");

const html = `<!doctype html>
<html lang="en" data-resolution="landscape">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<!-- GENERADO POR construir.mjs. No editar a mano. -->
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"><\/script>
<script src="motor.js"><\/script>
<style>
@font-face{font-family:'IBM Plex Sans';src:url('fonts/ibm-plex-sans-variable.ttf') format('truetype');font-weight:100 700;font-display:block}
@font-face{font-family:'IBM Plex Mono';src:url('fonts/ibm-plex-mono-400.ttf') format('truetype');font-weight:400;font-display:block}
@font-face{font-family:'IBM Plex Mono';src:url('fonts/ibm-plex-mono-600.ttf') format('truetype');font-weight:600 700;font-display:block}

/* Los colores salen de design.md, que a su vez los toma de theme/Color.kt. */
:root{
  --bg:#FFFFFF; --sup:#F7F6F1; --sup2:#ECEAE3; --line:#D9D6CC;
  --ink:#171715; --mute:#5F5E57; --accion:#171715; --marca:#F5C943;
  --alarma:#B43A36; --atencion:#2F68B7; --apagado:#5F5E57; --tenue2:#67655D;
  --mf-panel:#F7F6F1;
}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;background:var(--bg)}
#root{position:relative;width:1920px;height:1080px;overflow:hidden;background:var(--bg);
      color:var(--ink);font-family:'IBM Plex Sans',sans-serif;-webkit-font-smoothing:antialiased}
.mono{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
.mf-scene{background:var(--bg)}

/* --- A · el gancho ------------------------------------------------------ */
.gancho{position:relative;display:flex;flex-direction:column;justify-content:center;gap:26px;width:100%;height:100%;padding:0 150px}
.gancho h1{font-size:118px;font-weight:700;letter-spacing:-.03em;line-height:1.02}
.gancho p{font-size:60px;font-weight:400;color:var(--mute);letter-spacing:-.01em}
.fin svg{width:190px;height:190px;margin-bottom:10px;overflow:visible}
.fin .lema{font-size:44px;color:var(--mute);margin-top:-6px}
.fin h2 + .lema{margin-bottom:18px}
.firma{position:absolute;left:150px;bottom:86px;font-size:30px;letter-spacing:.2em;color:var(--tenue2)}

/* --- huecos de grabación ------------------------------------------------ */
.hueco{position:absolute;left:150px;top:72px;width:440px;height:936px}
.hueco-marco{width:100%;height:100%;border:3px dashed var(--line);border-radius:26px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:40px;
  background:repeating-linear-gradient(45deg,#F2F0EA 0 22px,#FFFFFF 22px 44px)}
.hueco-tag{font-size:26px;letter-spacing:.3em;color:var(--tenue2)}
.hueco-toma{font-size:52px;font-weight:700;color:var(--mute)}
.hueco-que{font-size:27px;line-height:1.45;color:var(--tenue2);text-align:center}

.tel{position:absolute;left:170px;top:72px;width:421px;height:936px;border-radius:26px;overflow:hidden;
     border:2px solid var(--ink);background:#fff}
.tel video{width:100%;height:100%;object-fit:cover;display:block}
.tel-z{width:100%;height:100%;will-change:transform}
.w.mf-r{display:inline-block;vertical-align:bottom}
.w > .mf-i{display:inline-block}
.marca{background-image:linear-gradient(var(--marca),var(--marca));background-repeat:no-repeat;
       background-position:0 88%;background-size:0% .34em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.abre{position:absolute;left:0;top:0;width:1920px;height:1080px}
.mf-scene{isolation:isolate}
.fondo{position:absolute;left:0;top:0;width:1920px;height:1080px;pointer-events:none}
.grito{position:absolute;left:150px;top:0;width:1620px;height:1080px;display:flex;flex-direction:column;justify-content:center;gap:14px}
.grito h1{font-size:132px;font-weight:700;letter-spacing:-.035em;line-height:1.04}
.grito h1.grito-max{font-size:176px;letter-spacing:-.04em}
.grito-pre{font-size:60px;font-weight:500;color:var(--mute);letter-spacing:-.015em;margin-bottom:10px}
.abre-mas{font-size:40px;font-weight:500;color:var(--ink)}
.abre-recorte{position:absolute;left:150px;top:250px;width:820px;height:540px;border-radius:26px;overflow:hidden;
              border:2px solid var(--ink);transform-origin:50% 50%}
.abre-recorte video{position:absolute;left:0;top:-61px;width:820px;height:1822px}
.abre-dato{position:absolute;left:1060px;top:0;height:1080px;display:flex;flex-direction:column;justify-content:center;gap:20px}
.abre-cifra{font-size:250px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--alarma);letter-spacing:-.045em;line-height:.95}
.abre-que{font-size:50px;font-weight:600;letter-spacing:-.015em}
.abre-pool{font-size:30px;color:var(--mute)}

/* --- columna de rótulo junto a la grabación ----------------------------- */
.col{position:absolute;left:700px;top:0;width:860px;height:1080px;
     display:flex;flex-direction:column;justify-content:center;gap:34px;padding-right:70px}
.col .rot{font-size:76px;font-weight:700;line-height:1.1;letter-spacing:-.028em}
.col .sub{font-size:38px;line-height:1.4;color:var(--mute)}

/* --- C · de dónde sale cada cifra --------------------------------------- */
.cab{position:absolute;left:150px;top:80px;display:flex;flex-direction:column;gap:12px}
.cab h2{font-size:64px;font-weight:700;letter-spacing:-.02em}
.cab .pool{font-size:30px;color:var(--mute)}
.fichas{position:absolute;left:150px;top:230px;width:1620px;display:flex;flex-direction:column;gap:20px}
.ficha{background:var(--sup);border:1px solid var(--line);border-radius:18px;padding:20px 34px 30px;
       display:flex;flex-direction:column;gap:10px}
/* el motor les pone .mf-r a las piezas que entran, con padding-bottom:.08em, y le gana a .ficha */
.fichas > .ficha{padding-bottom:30px}
.ficha-cab{display:flex;align-items:center;gap:14px}
.pip{width:15px;height:15px;border-radius:50%;flex:none}
.nivel{font-size:25px;font-weight:700;letter-spacing:.22em}
.ficha-dice{font-size:40px;font-weight:600;letter-spacing:-.015em;line-height:1.2}
.ficha-src{display:flex;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid var(--line)}
.ruta{font-size:25px;color:var(--mute)}
.campos{font-size:23px;color:var(--tenue2)}
.pie{position:absolute;left:150px;bottom:76px;right:150px;display:flex;justify-content:space-between;
     align-items:flex-end;gap:40px}
.pie .falta{font-size:27px;color:var(--mute);max-width:1150px;line-height:1.35}
.atrib{font-size:26px;color:var(--mute);text-align:right;flex:none}
/* la atribución donde se muestran datos de CoinGecko: la pide su guía de atribución */
.atrib-esq{position:absolute;right:150px;bottom:44px;font-size:22px;color:var(--tenue2);z-index:2}

/* --- F · los límites ---------------------------------------------------- */
.lim{position:relative;display:flex;flex-direction:column;justify-content:center;gap:40px;width:100%;height:100%;padding:0 150px}
.lim h2{font-size:70px;font-weight:700;letter-spacing:-.028em;line-height:1.12}
.lim .nota{font-size:36px;color:var(--mute);line-height:1.4}
.nos{display:flex;gap:22px;flex-wrap:wrap}
.no{display:inline-block;transform:scale(0);background:var(--ink);border-radius:999px;padding:18px 42px;font-size:44px;font-weight:700;color:#fff}

/* --- G · la terminal ---------------------------------------------------- */
.term{position:absolute;left:150px;top:214px;width:1620px;height:512px;background:var(--sup);
      border:1px solid var(--line);border-radius:20px;padding:46px 52px;display:flex;flex-direction:column;gap:12px}
.term .l{font-size:32px;line-height:1.55;white-space:pre}
.term .p{color:var(--tenue2)}
.term .o{color:var(--mute)}
.term .c{color:var(--ink)}
.termcap{position:absolute;left:150px;bottom:84px;font-size:58px;font-weight:700;letter-spacing:-.02em}

/* --- H · cierre --------------------------------------------------------- */
.fin{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;width:100%;height:100%}
.fin h2{font-size:132px;font-weight:700;letter-spacing:-.035em}
.fin .donde{font-size:40px;color:var(--mute)}
.fin .apk{font-size:34px;color:var(--mute)}
.fin .autor{font-size:32px;color:var(--ink);margin-top:34px}
.fin .autor b{font-weight:600}
.fin .redes{font-size:26px;color:var(--mute);margin-top:4px}
.fin .atrib-fin{position:absolute;bottom:76px;font-size:28px;color:var(--mute)}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}"
     data-width="1920" data-height="1080" data-spring="firme" data-layout-allow-overflow>

  <!-- A · 0–14 · el dolor dicho, el dolor medido, la pregunta -->
  <section class="mf-scene" data-in="${A1}" data-out="${A2}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="grito">
      <h1>${palabras("Everyone sees the price.", A1 + 0.3, 0.09)}</h1>
      <h1>${palabras("Nobody sees the", A1 + 1.5, 0.09)} ${marcado(palabras("exit.", A1 + 1.8), A1 + 2.3)}</h1>
    </div>
  </section>

  <section class="mf-scene" data-in="${A2}" data-out="${A3}" data-cut>
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="grito">
      <p class="grito-pre" data-in="${A2 + 0.2}">When sellers pile up in a thin pool,</p>
      <h1>${palabras("the last one out gets the", A2 + 1.2, 0.08)} ${marcado(palabras("worst price.", A2 + 1.6), A2 + 2.1)}</h1>
    </div>
  </section>

  <section class="mf-scene" data-in="${A3}" data-out="${A4}" data-cut>
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="abre">
      <div class="abre-recorte" data-golpe="${A3},0.6,1.14">
        <video id="v-abre" src="clips/abre.mp4" data-start="${A3}" data-duration="${A4 - A3 + 0.4}"
               data-track-index="2" muted playsinline></video>
      </div>
      <div class="abre-dato">
        <span class="abre-cifra" data-cifra="${ventaPct.toFixed(1)},${A3 + 0.15},1.1,1" data-suf="%" data-leer="no">0%</span>
        <span class="abre-que" data-in="${A3 + 0.9}">of traders were selling</span>
        <span class="abre-mas" data-in="${A3 + 1.4}">${esc(ventaDetalle)}</span>
        <span class="abre-pool" data-in="${A3 + 2.2}">${esc(ventaBase)}</span>
        <span class="abre-pool mono" data-in="${A3 + 2.5}" data-leer="no">${esc(exit.pool.name)} · ${esc(exit.pool.dex)}</span>
      </div>
    </div>
  </section>

  <section class="mf-scene" data-in="${A4}" data-out="${B.A.out}" data-cut>
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="grito">
      <h1 class="grito-max">${palabras("Can I still", A4 + 0.1, 0.09)} ${marcado(palabras("get out?", A4 + 0.35, 0.09), A4 + 0.8)}</h1>
    </div>
  </section>

  <!-- B · 14–29 · la lista viva -->
  <section class="mf-scene" data-in="${B.B.in}" data-out="${B.B.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    ${telefono("b", B.B)}
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="col">
      <p class="rot">${palabras("Every trending Solana pool,", B.B.in + 1)} ${marcado(palabras("already read.", B.B.in + 1.4), B.B.in + 2)}</p>
      <p class="sub" data-in="${B.B.in + 3}">The flagged rows stand out before you tap anything.</p>
      <p class="rot">${palabras("Open one: what it found,", B.B.in + 10.8)} ${marcado(palabras("and where it read it.", B.B.in + 11.3), B.B.in + 12)}</p>
    </div>
  </section>

  <!-- C · 35–60 · de dónde sale cada cifra -->
  <section class="mf-scene" data-in="${B.C.in}" data-out="${B.C.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="cab">
      <h2>${palabras("Where each number comes from", B.C.in + 0.4)}</h2>
      <span class="pool mono" data-in="${B.C.in + 1}" data-leer="no">${esc(exit.pool.name)} · ${esc(exit.pool.dex)}</span>
    </div>
    <div class="fichas">${fichas.map((f, i) => ficha(f, i, B.C.in + 2 + i * 5.5)).join("")}</div>
    <div class="pie">
      <p class="falta" data-in="${B.C.in + 19}">${esc(faltanFrase)}</p>
      <span class="atrib mono" data-in="${B.C.in + 2}" data-leer="no">${esc(atrib)}<br>${esc(fechaCorta)}</span>
    </div>
  </section>

  <!-- D · 60–94 · el flujo de billetera, que es el requisito -->
  <section class="mf-scene" data-in="${B.D.in}" data-out="${B.D.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    ${telefono("d", B.D)}
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="col">
      <p class="rot">${palabras("The wallet is empty.", B.D.in + 2.5)}</p>
      <p class="rot">${marcado(palabras("Nothing moves.", B.D.in + 3.4), B.D.in + 4.2)}</p>
      <p class="sub" data-in="${B.D.in + 7}">The server builds the message, the phone signs it, and the server
         checks it against the key that signed. What it keeps is a public key and the pools it
         watches.</p>
    </div>
  </section>

  <!-- E · 94–124 · el aviso -->
  <section class="mf-scene" data-in="${B.E.in}" data-out="${B.E.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    ${telefono("e", B.E)}
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="col">
      <p class="rot">${palabras("Signing starts the watch.", B.E.in + 1.6)}</p>
      <p class="rot">${palabras("The first check runs", B.E.in + 2.6)} ${marcado(palabras("immediately.", B.E.in + 2.9), B.E.in + 3.6)}</p>
      <p class="sub" data-in="${B.E.in + 13}">After that, about every 30 minutes — Android decides exactly when —
         and it only speaks up when something got worse. What it already told you, it does not
         repeat.</p>
    </div>
  </section>

  <!-- S · lo propio de Seeker: SKR y el Genesis Token, leídos en mainnet -->
  <section class="mf-scene" data-in="${B.S.in}" data-out="${B.S.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    ${telefono("s", B.S)}
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="col">
      <p class="rot">${marcado(palabras("Built for Seeker.", B.S.in + 0.4), B.S.in + 1.0)}</p>
      <p class="sub" data-in="${B.S.in + 1.3}">Connect, and it reads your wallet on Solana mainnet: your SKR, and
         whether it holds a Seeker Genesis Token.</p>
      <p class="rot" data-in="${B.S.in + 3.6}">${palabras("SKR’s own exit,", B.S.in + 3.6)} ${marcado(palabras("read the same way.", B.S.in + 4.0), B.S.in + 4.6)}</p>
      <p class="rot" data-in="${B.S.in + 8.0}">${palabras("Sign, and a Genesis Token", B.S.in + 8.0)} ${marcado(palabras("proves it’s a Seeker.", B.S.in + 8.5), B.S.in + 9.2)}</p>
      <p class="sub" data-in="${B.S.in + 9.8}">One token, one wallet. This one has none, so it says so.</p>
    </div>
  </section>

  <!-- F · los límites, de frente -->
  <section class="mf-scene" data-in="${B.F.in}" data-out="${B.F.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <span class="atrib-esq mono" data-leer="no">${esc(atrib)}</span>
    <div class="lim">
      <h2>${palabras("Liquidity events exist for PumpSwap and Meteora DAMM v2", B.F.in + 1.2, 0.06)} ${marcado(palabras("only.", B.F.in + 1.8), B.F.in + 2.4)}</h2>
      <p class="nota" data-in="${B.F.in + 5}">That is the API's limit, not a shortcut: <span data-cifra="${conEventos},${B.F.in + 5.4},0.9,0">0</span> of today's
         ${pools.length} trending Solana pools are on a DEX it covers. The app says so on the pool
         it cannot read, instead of leaving a gap.</p>
      <div class="nos">
        <!-- cada píldora cae con su frase de la voz: «never swaps», «never holds your keys»,
             «never tells you what to do» -->
        <span class="no" data-golpe="${B.F.in + 17.2},0.5,0">No swap</span>
        <span class="no" data-golpe="${B.F.in + 18.4},0.5,0">No custody</span>
        <span class="no" data-golpe="${B.F.in + 19.8},0.5,0">No advice</span>
      </div>
    </div>
  </section>

  <!-- G · 148–166 · se corre desde el README -->
  <section class="mf-scene" data-in="${B.G.in}" data-out="${B.G.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="term">${lineasTerminal}</div>
    <p class="termcap">${palabras("Clone it. Two commands.", B.G.in + 10.6, 0.09)} ${marcado(palabras("No npm install.", B.G.in + 11.2, 0.09), B.G.in + 11.9)}</p>
  </section>

  <!-- H · 166–175 · cierre -->
  <section class="mf-scene" data-in="${B.H.in}" data-out="${B.H.out}">
    <canvas class="fondo" width="1920" height="1080" aria-hidden="true"></canvas>
    <div class="fin">
      <svg id="logo-h" data-t0="${B.H.in + 0.3}" viewBox="0 0 100 100" aria-hidden="true">
        <rect class="lr" width="100" height="100" rx="22" fill="#171715" opacity="0"/>
        <polygon class="ln" points="77,22 51,50 77,78" fill="#F5C943" opacity="0"/>
        <polygon class="lb" points="25,22 42,22 42,78 25,78" fill="#FFFFFF" opacity="0"/>
        <polygon class="lp" points="51,22 77,22 51,50 77,78 51,78" fill="#FFFFFF" opacity="0"/>
      </svg>
      <h2 data-in="${B.H.in + 1.2}">KYWO</h2>
      <p class="lema" data-in="${B.H.in + 1.6}">Know your way out</p>
      <p class="donde mono" data-in="${B.H.in + 2.0}" data-leer="no">github.com/odiseo159-beep/la-salida</p>
      <p class="apk" data-in="${B.H.in + 2.6}">Installable APK in Releases</p>
      <p class="autor" data-in="${B.H.in + 3.4}">Built by <b>Daniel Francia</b> · Lima, Peru</p>
      <p class="redes mono" data-in="${B.H.in + 3.8}" data-leer="no">X @Thecomodor159 · GitHub odiseo159-beep · LinkedIn daniel-francia-asencio</p>
      <span class="atrib-fin mono" data-in="${B.H.in + 2.6}" data-leer="no">${esc(atrib)}</span>
    </div>
  </section>
</div>
<script>window.KYWO_FONDO = ${JSON.stringify(FONDO)};<\/script>
<script>
${readFileSync(new URL("./efectos.js", import.meta.url), "utf8").replace(/<\/script/gi, "<\\/script")}
<\/script>
<script>
window.__timelines = window.__timelines || {};
window.__timelines["main"] = MF.run({ id: "main", frame: (t) => window.KYWO_FX && window.KYWO_FX(t) });
<\/script>
</body>
</html>
`;

writeFileSync("index.html", html);
console.log(`index.html escrito · ${DUR}s`);
console.log(`  pool del inserto: ${exit.pool.name} (${exit.pool.dex}) · nivel ${exit.nivel}`);
console.log(`  fichas: ${fichas.map((f) => f.nivel).join(", ")}`);
console.log(`  no leídos: ${faltanFrase || "ninguno"}`);
console.log(`  DEX con eventos: ${conEventos}/${pools.length}`);
console.log(`  atribución: "${atrib}"`);

// ---------------------------------------------------------------------------------------
// La narración. Mismo origen que los rótulos: las cifras salen de la captura, no de mi
// memoria. Se escribe un .txt por bloque para que el TTS quede alineado con el bloque y una
// toma que se repita no obligue a regenerar el resto.
// ---------------------------------------------------------------------------------------

const alarma = fichas.find((f) => f.nivel === "alarma") ?? fichas[0];

const NARRACION = [
  ["01-a", B.A, `Everyone sees the price. Nobody sees the exit. When sellers pile up, the last one
    out gets the worst price. In the last hour, two in three traders on this pool were selling. Can you get out?`],

  ["02-b", B.B, `KYWO. Know Your Way Out. A native Android app for Seeker. It has already read every
    pool trending on Solana. Open one, and it tells you what it found, and where it read it.`],

  ["03-c", B.C, `And every finding names where it came from. ${alarma.titular} Underneath it,
    the endpoint and the exact fields behind that number, so anyone can check it.
    ${faltanFrase}`],

  ["04-d", B.D, `To be told when something changes, you sign a watchlist. This is the wallet
    flow, through Seeker Connect. The wallet can be empty: nothing moves, no token is approved,
    no transaction is sent. The server writes the message, the phone signs it, and the server
    verifies it against the key that signed. What it stores is a public key and the pools it
    watches: not your position, and not what you have already been told.`],

  ["05-e", B.E, `Signing is what starts the watch, so the first check runs straight away. There
    it is. Tap it and the app opens. After this it checks about every thirty minutes in the
    background, and it only speaks up when something got worse.`],

  ["05-s", B.S, `Built for Seeker. Connect, and it reads your wallet on mainnet: your SKR, and your
    Genesis Token. Sign, and the Genesis Token proves it is a Seeker.`],
  ["06-f", B.F, `One limit, up front: liquidity events exist for PumpSwap and Meteora DAMM v2
    only. That is the API's boundary, not a shortcut, and today it covers ${conEventos} of the
    ${pools.length} trending pools. Where it cannot read, the app says so. It never swaps,
    never holds your keys, and never tells you what to do.`],

  ["07-g", B.G, `It runs from the README. Clone it, start the proxy with Node, with no install
    step and no dependencies, and it answers. The API key lives on the server. Nothing is
    bundled into the APK.`],

  ["08-h", B.H, `KYWO. Know your way out. The repository is public and the installable APK is in Releases.`],
];

const limpio = (t) => t.replace(/\s+/g, " ").trim();
const PALABRAS_POR_MINUTO = 150;

mkdirSync("narracion", { recursive: true });
let md = `# Narración · ${DUR} s

GENERADO POR construir.mjs. Las cifras salen de datos/captura-*.json.

`;
md += `| Bloque | Entra | Dur. | Pal. | Cabe a ${PALABRAS_POR_MINUTO} ppm |
|---|---|---|---|---|
`;
let apretado = 0;
for (const [id, b, texto] of NARRACION) {
  const t = limpio(texto);
  writeFileSync(`narracion/${id}.txt`, t + String.fromCharCode(10));
  const pal = t.split(/\s+/).length;
  const dur = b.out - b.in;
  const necesita = (pal / PALABRAS_POR_MINUTO) * 60;
  const cabe = necesita <= dur * 0.92; // 8% de aire para respirar
  if (!cabe) apretado++;
  md += `| ${id} | ${b.in}s | ${dur}s | ${pal} | ${necesita.toFixed(1)}s ${cabe ? "ok" : "APRETADO"} |
`;
  md += `
> ${t}

`;
}
writeFileSync("narracion.md", md);
console.log(`narración: ${NARRACION.length} bloques` + (apretado ? ` · ${apretado} APRETADO(S)` : " · todos caben"));
if (apretado) {
  console.error(`
${apretado} bloque(s) de narración no caben. Recorta el texto; nunca aceleres la voz.`);
  process.exitCode = 1;
}
