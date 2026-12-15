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
const faltanNombres = faltantes.map((f) => EN_UNA_LINEA[f.id] ?? f.id);
const razonUnica = [...new Set(faltantes.map((f) => f.razon))];
// Corta a propósito: en el pie del inserto solo hay sitio para una línea que se alcance a
// leer. Dice cuántos faltan, por qué, y cuáles.
const unaSola = faltantes.length === 1;
const faltanFrase = faltantes.length === 0 ? ""
  : `${CUANTOS[faltantes.length] ?? faltantes.length} more ${unaSola ? "finding" : "findings"} ${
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
  A: { in: 0, out: 9 },
  B: { in: 9, out: 35 },
  C: { in: 35, out: 60 },
  D: { in: 60, out: 94 },
  E: { in: 94, out: 124 },
  F: { in: 124, out: 148 },
  G: { in: 148, out: 166 },
  H: { in: 166, out: 175 },
};
const DUR = B.H.out;

// Hueco de grabación: imposible de confundir con metraje.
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
// entre los 52 px de padding. JetBrains Mono a 32 px avanza 19,2 px por carácter: caben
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

let tT = 149;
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
@font-face{font-family:'Archivo';src:url('fonts/archivo-latin-400-normal.woff2') format('woff2');font-weight:400;font-display:block}
@font-face{font-family:'Archivo';src:url('fonts/archivo-latin-600-normal.woff2') format('woff2');font-weight:600;font-display:block}
@font-face{font-family:'Archivo';src:url('fonts/archivo-latin-700-normal.woff2') format('woff2');font-weight:700;font-display:block}
@font-face{font-family:'JetBrains Mono';src:url('fonts/jetbrains-mono-latin-400-normal.woff2') format('woff2');font-weight:400;font-display:block}
@font-face{font-family:'JetBrains Mono';src:url('fonts/jetbrains-mono-latin-700-normal.woff2') format('woff2');font-weight:700;font-display:block}

/* Los colores salen de design.md, que a su vez los toma de theme/Color.kt. */
:root{
  --bg:#14110F; --sup:#1E1A18; --sup2:#2A2522; --line:#4A4744;
  --ink:#EDE8E4; --mute:#B5ADA7; --accion:#D8CFC8;
  --alarma:#EF8B80; --atencion:#E8B14C; --apagado:#B5ADA7; --tenue2:#8A8480;
  --mf-panel:#1E1A18;
}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;background:var(--bg)}
#root{position:relative;width:1920px;height:1080px;overflow:hidden;background:var(--bg);
      color:var(--ink);font-family:'Archivo',sans-serif;-webkit-font-smoothing:antialiased}
.mono{font-family:'JetBrains Mono',monospace;font-variant-numeric:tabular-nums}
.mf-scene{background:var(--bg)}

/* --- A · el gancho ------------------------------------------------------ */
.gancho{display:flex;flex-direction:column;justify-content:center;gap:26px;width:100%;height:100%;padding:0 150px}
.gancho h1{font-size:118px;font-weight:700;letter-spacing:-.03em;line-height:1.02}
.gancho p{font-size:60px;font-weight:400;color:var(--mute);letter-spacing:-.01em}
.firma{position:absolute;left:150px;bottom:86px;font-size:30px;letter-spacing:.2em;color:var(--tenue2)}

/* --- huecos de grabación ------------------------------------------------ */
.hueco{position:absolute;left:150px;top:72px;width:440px;height:936px}
.hueco-marco{width:100%;height:100%;border:3px dashed var(--line);border-radius:26px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:40px;
  background:repeating-linear-gradient(45deg,#1A1614 0 22px,#14110F 22px 44px)}
.hueco-tag{font-size:26px;letter-spacing:.3em;color:var(--tenue2)}
.hueco-toma{font-size:52px;font-weight:700;color:var(--mute)}
.hueco-que{font-size:27px;line-height:1.45;color:var(--tenue2);text-align:center}

/* --- columna de rótulo junto a la grabación ----------------------------- */
.col{position:absolute;left:700px;top:0;width:1070px;height:1080px;
     display:flex;flex-direction:column;justify-content:center;gap:34px;padding-right:70px}
.col .rot{font-size:56px;font-weight:600;line-height:1.24;letter-spacing:-.015em}
.col .sub{font-size:38px;line-height:1.4;color:var(--mute)}

/* --- C · de dónde sale cada cifra --------------------------------------- */
.cab{position:absolute;left:150px;top:80px;display:flex;flex-direction:column;gap:12px}
.cab h2{font-size:64px;font-weight:700;letter-spacing:-.02em}
.cab .pool{font-size:30px;color:var(--mute)}
.fichas{position:absolute;left:150px;top:230px;width:1620px;display:flex;flex-direction:column;gap:20px}
.ficha{background:var(--sup);border:1px solid var(--line);border-radius:18px;padding:20px 34px;
       display:flex;flex-direction:column;gap:10px}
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

/* --- F · los límites ---------------------------------------------------- */
.lim{display:flex;flex-direction:column;justify-content:center;gap:40px;width:100%;height:100%;padding:0 150px}
.lim h2{font-size:58px;font-weight:600;letter-spacing:-.02em;line-height:1.22}
.lim .nota{font-size:36px;color:var(--mute);line-height:1.4}
.nos{display:flex;gap:22px;flex-wrap:wrap}
.no{border:1px solid var(--line);border-radius:999px;padding:16px 38px;font-size:40px;font-weight:600;color:var(--mute)}

/* --- G · la terminal ---------------------------------------------------- */
.term{position:absolute;left:150px;top:214px;width:1620px;height:512px;background:var(--sup);
      border:1px solid var(--line);border-radius:20px;padding:46px 52px;display:flex;flex-direction:column;gap:12px}
.term .l{font-size:32px;line-height:1.55;white-space:pre}
.term .p{color:var(--atencion)}
.term .o{color:var(--mute)}
.term .c{color:var(--ink)}
.termcap{position:absolute;left:150px;bottom:92px;font-size:44px;font-weight:600}

/* --- H · cierre --------------------------------------------------------- */
.fin{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;width:100%;height:100%}
.fin h2{font-size:132px;font-weight:700;letter-spacing:-.035em}
.fin .donde{font-size:40px;color:var(--mute)}
.fin .apk{font-size:34px;color:var(--mute)}
.fin .atrib-fin{position:absolute;bottom:76px;font-size:28px;color:var(--mute)}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}"
     data-width="1920" data-height="1080" data-spring="firme" data-layout-allow-overflow>

  <!-- A · 0–9 · el gancho, sobre la grabación -->
  <section class="mf-scene" data-in="${B.A.in}" data-out="${B.A.out}">
    ${hueco("shot 1", "the live list, scrolling")}
    <div class="col">
      <div class="gancho" style="padding:0">
        <h1 data-in="0.8">Can I get out of this token?</h1>
        <p data-in="2.8">And what does leaving cost me?</p>
      </div>
    </div>
  </section>

  <!-- B · 9–35 · la lista viva -->
  <section class="mf-scene" data-in="${B.B.in}" data-out="${B.B.out}">
    ${hueco("shots 1–2", "the list discriminates, then one pool opens")}
    <div class="col">
      <p class="rot" data-in="11">No score out of 100. Named findings, each with its source.</p>
    </div>
  </section>

  <!-- C · 35–60 · de dónde sale cada cifra -->
  <section class="mf-scene" data-in="${B.C.in}" data-out="${B.C.out}">
    <div class="cab">
      <h2 data-in="35.5">Where each number comes from</h2>
      <span class="pool mono" data-in="36" data-leer="no">${esc(exit.pool.name)} · ${esc(exit.pool.dex)}</span>
    </div>
    <div class="fichas">${fichas.map((f, i) => ficha(f, i, 37 + i * 5.5)).join("")}</div>
    <div class="pie">
      <p class="falta" data-in="54">${esc(faltanFrase)}</p>
      <span class="atrib mono" data-in="37" data-leer="no">${esc(atrib)}<br>${esc(fechaCorta)}</span>
    </div>
  </section>

  <!-- D · 60–94 · el flujo de billetera, que es el requisito -->
  <section class="mf-scene" data-in="${B.D.in}" data-out="${B.D.out}">
    ${hueco("shots 3–4", "Seeker Connect, then signing the watchlist")}
    <div class="col">
      <p class="rot" data-in="63">The wallet is empty. Nothing moves.</p>
      <p class="sub" data-in="66">The server builds the message, the phone signs it, and the server
         checks it against the key that signed. What it keeps is a public key and the pools it
         watches.</p>
    </div>
  </section>

  <!-- E · 94–124 · el aviso -->
  <section class="mf-scene" data-in="${B.E.in}" data-out="${B.E.out}">
    ${hueco("shots 5–6", "the alert arrives, and opens the pool")}
    <div class="col">
      <p class="rot" data-in="96">Signing starts the watch. The first check runs immediately.</p>
      <p class="sub" data-in="108">After that, about every 30 minutes — Android decides exactly when —
         and it only speaks up when something got worse. What it already told you, it does not
         repeat.</p>
    </div>
  </section>

  <!-- F · 124–148 · los límites, de frente -->
  <section class="mf-scene" data-in="${B.F.in}" data-out="${B.F.out}">
    <div class="lim">
      <h2 data-in="125.5">Liquidity events exist for PumpSwap and Meteora DAMM v2 only.</h2>
      <p class="nota" data-in="129">That is the API's limit, not a shortcut: ${conEventos} of today's
         ${pools.length} trending Solana pools are on a DEX it covers. The app says so on the pool
         it cannot read, instead of leaving a gap.</p>
      <div class="nos">
        <span class="no" data-in="136">No swap</span>
        <span class="no" data-in="136.6">No custody</span>
        <span class="no" data-in="137.2">No advice</span>
      </div>
    </div>
  </section>

  <!-- G · 148–166 · se corre desde el README -->
  <section class="mf-scene" data-in="${B.G.in}" data-out="${B.G.out}">
    <div class="term">${lineasTerminal}</div>
    <p class="termcap" data-in="159">Clone it. Two commands. No npm install.</p>
  </section>

  <!-- H · 166–175 · cierre -->
  <section class="mf-scene" data-in="${B.H.in}" data-out="${B.H.out}">
    <div class="fin">
      <h2 data-in="166.8">KYWO</h2>
      <p class="donde mono" data-in="167.6" data-leer="no">github.com/odiseo159-beep/la-salida</p>
      <p class="apk" data-in="168.4">Installable APK in Releases</p>
      <span class="atrib-fin mono" data-in="168.4" data-leer="no">${esc(atrib)}</span>
    </div>
  </section>
</div>
<script>
window.__timelines = window.__timelines || {};
window.__timelines["main"] = MF.run({ id: "main" });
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
  ["01-a", B.A, `A screener tells you what a token is worth. Not whether you can get out of it.`],

  ["02-b", B.B, `KYWO — Know Your Way Out — is a native Android app for Seeker. It opens on the pools trending on
    Solana right now, and it has already read every one. A few rows are flagged, most are not:
    the list decides before you touch anything. Open one and it tells you what it found, in
    plain language.`],

  ["03-c", B.C, `And every finding names where it came from. ${alarma.titular} Underneath it,
    the endpoint and the exact fields behind that number, so anyone can check it.
    ${faltanFrase}`],

  ["04-d", B.D, `To be told when something changes, you sign a watchlist. This is the wallet
    flow, through Seeker Connect. The wallet can be empty: nothing moves, no token is approved,
    no transaction is sent. The server writes the message, the phone signs it, and the server
    verifies it against the key that signed. What it stores is a public key and the pools it
    watches: not your position, and not what you have already been told.`],

  ["05-e", B.E, `Signing is what starts the watch, so the first check runs straight away. There
    it is. Tap the notification and the app opens on that pool. After this it checks about every
    thirty minutes in the background, and it only speaks up when something got worse. What it
    has already told you, it does not repeat.`],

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
