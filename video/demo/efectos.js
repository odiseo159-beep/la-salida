/* efectos.js · lo que el motor no trae, como función pura del tiempo.
 *
 * MF.run llama a KYWO_FX(t) en cada cuadro. Nada aquí usa transiciones CSS ni timers:
 * el render pide cuadros en cualquier orden y cada uno tiene que salir igual.
 *
 *   [data-zoom-kf='[[t,escala,ox%,oy%],...]'][data-t0]   acercamiento al teléfono entero (y su .col se corre)
 *   [data-marca="t"]                    subrayado amarillo que se barre desde t
 *   [data-cifra="hasta,in,dur,dec"]     cifra que cuenta hasta su valor (+ data-suf)
 *   [data-golpe="in,dur,escala0"]       entra desde escala0 hasta 1, sin rebote
 *   [data-hasta="t"]                    visible hasta t, después corte seco
 *   svg#logo-h[data-t0]                 el logo se arma: fondo, barra, pieza y la muesca al final
 *   canvas.fondo                        el fondo: los pools de la lista como haces de fibras (window.KYWO_FONDO)
 */
(function () {
  "use strict";
  const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const eio3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const eoExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const nums = (s) => String(s).split(",").map(Number);

  const zooms = $$("[data-zoom-kf]").map((el) => ({ el, tel: el.parentNode, col: el.parentNode.parentNode.querySelector(".col"), t0: +el.dataset.t0, dur: +el.dataset.dur, kf: JSON.parse(el.dataset.zoomKf) }));
  const marcas = $$("[data-marca]").map((el) => ({ el, t0: +el.dataset.marca }));
  const cifras = $$("[data-cifra]").map((el) => {
    const [to, a, d, dec] = nums(el.dataset.cifra);
    return { el, to, a, d, dec: dec || 0, suf: el.dataset.suf || "" };
  });
  const golpes = $$("[data-golpe]").map((el) => {
    const [a, d, s0] = nums(el.dataset.golpe);
    return { el, a, d, s0 };
  });
  const cortes = $$("[data-hasta]").map((el) => ({ el, h: +el.dataset.hasta }));
  const logo = document.getElementById("logo-h");

  // ── el fondo ─────────────────────────────────────────────────────
  // Cada pool de la lista es un haz de fibras que corre hacia una salida fuera del cuadro, a la
  // derecha. Más liquidez, más fibras. El color es su nivel (gris, azul, rojo), muy tenue.
  // Por los pools en alarma corren partículas hacia la salida: vendedores yéndose.
  const F = window.KYWO_FONDO || { pools: [] };
  const RGB = { alarma: "180,58,54", atencion: "47,104,183", info: "95,94,87" };
  const W = 1920, H = 1080, GX = 2080, GY = 700;  // la salida, abajo de la cifra de la apertura
  const lienzos = $$("canvas.fondo").map((c) => ({ c, g: c.getContext("2d"), sc: c.parentNode }));
  const azar = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const fibras = [];
  F.pools.forEach((p, i) => {
    const n = Math.max(3, Math.min(9, Math.round((Math.log10(Math.max(p.r, 1e4)) - 4) * 3) + 3));
    const y0 = -80 + ((i + 0.5) / F.pools.length) * (H + 160);
    // un haz comparte su onda: así cada pool se lee como una cinta y no como hilos sueltos
    const fase = azar(i * 13) * 6.283, amp = 14 + azar(i * 7) * 18, lam = 760 + azar(i * 5) * 520;
    for (let j = 0; j < n; j++) {
      fibras.push({ p, i, j, n, y0: y0 + (j - (n - 1) / 2) * 4.5, fase: fase + j * 0.09,
                    amp: amp * (1 + (j - (n - 1) / 2) * 0.03), lam });
    }
  });
  const suave = (u) => u * u * (3 - 2 * u);
  const ventana = (t, a, b, f) => c01((t - a) / f) * (1 - c01((t - b) / f));
  function yEn(f, x, t, cintura) {
    const u = Math.pow(c01(x / GX), 1.35), s = suave(u);
    const yE = GY + ((f.i + 0.5) / F.pools.length - 0.5) * 2 * cintura + (f.j - (f.n - 1) / 2) * 1.2;
    return f.y0 + (yE - f.y0) * s + f.amp * (1 - s) * Math.sin((x / f.lam) * 6.283 - t * 0.55 + f.fase);
  }
  function fondo(g, t) {
    g.clearRect(0, 0, W, H);
    const fuerza = 1 - 0.45 * c01((t - F.fuerte) / 1.2);                 // la apertura, más presente
    const angosto = F.a2 ? ventana(t, F.a2[0], F.a2[1], 0.9) : 0;         // «thin pool»: se estrecha
    const enciende = F.a3 ? ventana(t, F.a3[0] + 0.3, F.a3[1], 0.6) : 0;  // el pool del inserto
    const cintura = 150 - 105 * angosto;
    g.lineCap = "round";
    for (const f of fibras) {
      const base = f.p.nivel === "alarma" ? 0.17 : f.p.nivel === "atencion" ? 0.14 : 0.11;
      const hi = f.p.hi ? enciende : 0;
      const resto = 1 - 0.6 * enciende * (1 - f.p.hi);
      g.strokeStyle = "rgba(" + RGB[f.p.nivel] + "," + ((base + 0.2 * hi) * fuerza * resto).toFixed(3) + ")";
      g.lineWidth = 1 + 0.4 * hi;
      g.beginPath();
      for (let x = -20; x <= W + 40; x += 24) {
        const y = yEn(f, x, t, cintura);
        if (x === -20) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      if (f.p.nivel === "alarma" && f.j % 2 === 0) {
        g.fillStyle = "rgba(" + RGB.alarma + "," + ((0.42 + 0.4 * hi) * fuerza * resto).toFixed(3) + ")";
        for (let k = 0; k < 2; k++) {
          const vel = 110 + azar(f.i * 31 + f.j * 7 + k) * 70;
          const x = ((t * vel + azar(f.i * 17 + f.j + k * 5) * (W + 200)) % (W + 200)) - 100;
          const y = yEn(f, x, t, cintura);
          g.beginPath(); g.arc(x, y, 2.4, 0, 6.283); g.fill();
        }
      }
    }
  }

  function enZoom(kf, t) {
    if (t <= kf[0][0]) return kf[0];
    for (let i = 0; i < kf.length - 1; i++) {
      const a = kf[i], b = kf[i + 1];
      if (t <= b[0]) {
        const p = eio3(c01((t - a[0]) / (b[0] - a[0])));
        return [t, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p, a[3] + (b[3] - a[3]) * p];
      }
    }
    return kf[kf.length - 1];
  }

  const escalar = (el, cx, cy, s) =>
    el.setAttribute("transform", `translate(${cx},${cy}) scale(${s.toFixed(4)}) translate(${-cx},${-cy})`);

  window.KYWO_FX = function (t) {
    for (const l of lienzos) if (l.sc.style.visibility !== "hidden") fondo(l.g, t);
    for (const z of zooms) {
      const k = enZoom(z.kf, t - z.t0);
      z.tel.style.transformOrigin = `${k[2].toFixed(2)}% ${k[3].toFixed(2)}%`;
      z.tel.style.transform = `scale(${k[1].toFixed(4)})`;
      // lo que crece el marco hacia la derecha es lo que se corre el texto que lo acompaña
      if (z.col) z.col.style.transform = `translateX(${((k[1] - 1) * z.tel.offsetWidth * (1 - k[2] / 100)).toFixed(2)}px)`;
      // HyperFrames deja el <video> en visibility:visible aunque su escena esté oculta:
      // la opacidad sí la hereda, así que el teléfono se apaga fuera de su tramo.
      const dentro = t >= z.t0 && t < z.t0 + z.dur + 0.25;
      z.tel.style.opacity = dentro ? "1" : "0";
    }
    for (const m of marcas) {
      const p = eoExpo(c01((t - m.t0) / 0.55));
      m.el.style.backgroundSize = `${(p * 100).toFixed(2)}% 0.34em`;
    }
    for (const c of cifras) {
      const p = eoExpo(c01((t - c.a) / c.d));
      const v = (c.to * p).toFixed(c.dec) + c.suf;
      if (c.el.textContent !== v) c.el.textContent = v;
    }
    for (const g of golpes) {
      const p = eoExpo(c01((t - g.a) / g.d));
      g.el.style.transform = `scale(${(g.s0 + (1 - g.s0) * p).toFixed(4)})`;
    }
    for (const c of cortes) c.el.style.opacity = t < c.h ? "1" : "0";

    if (logo) {
      const t0 = +logo.dataset.t0;
      const pr = eoExpo(c01((t - t0) / 0.45));
      const pb = eoExpo(c01((t - t0 - 0.2) / 0.55));
      const pp = eoExpo(c01((t - t0 - 0.35) / 0.55));
      const pn = eoExpo(c01((t - t0 - 0.8) / 0.45));
      const r = logo.querySelector(".lr"), b = logo.querySelector(".lb"), q = logo.querySelector(".lp"), n = logo.querySelector(".ln");
      escalar(r, 50, 50, 0.6 + 0.4 * pr); r.style.opacity = pr;
      b.setAttribute("transform", `translate(${(-30 * (1 - pb)).toFixed(2)},0)`); b.style.opacity = pb;
      q.setAttribute("transform", `translate(${(30 * (1 - pp)).toFixed(2)},0)`); q.style.opacity = pp;
      escalar(n, 64, 50, pn); n.style.opacity = pn > 0 ? 1 : 0;
    }
  };
})();
