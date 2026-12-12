/* motionforge · motor.js
 *
 * Cada cuadro es una función pura del tiempo. GSAP solo mueve un reloj: la propiedad `t`
 * tiene un setter, así que el cuadro se dibuja al aplicar el valor y no depende de callbacks
 * ni del orden en que el render pida los cuadros.
 *
 * Todo el guion vive en el HTML, en tiempos de la rejilla (data-bpm en la raíz):
 *
 *   .mf-scene  [data-in][data-out]           escena a cuadro completo; entra barrida (data-cut = corte seco)
 *              [data-enter="push-up|push-down|push-left|push-right"]   entra empujando a la anterior: un paneo
 *   .mf-stage  [data-cx][data-cy][data-rest][data-push]   el escenario de la forma única
 *              [data-follow="0..1"] la cámara sigue a la forma   [data-glide] qué tan rápido se mueve la cámara
 *   .mf-panel  [data-in][data-out][data-w][data-h][data-r][data-fill][data-line][data-zoom]
 *              [data-x][data-y]                 donde esta la forma en ese estado: asi viaja
 *              [data-actor] [data-click="x,y"] [data-tap="t,x,y; ..."] [data-move="a,b"] [data-aside="x,y"]
 *   .mf-cursor [data-actor][data-rest="x,y"]   un cursor por personaje
 *   [data-spring="firme"] en la raiz           la forma llega sin rebote
 *   [data-entra="0.9"] en la raíz              segundos que tarda un estado en quedar armado: su
 *                                              contenido no aparece antes. mf.py lee el mismo valor
 *   [data-in]  (+ [data-out])                texto que sube por su línea de máscara
 *   [data-type="in,dur"]                     texto que se teclea (.mf-caret al lado parpadea)
 *   [data-count="hasta,in,dur"] (+data-from, data-pad)   contador
 *   [data-draw="in,dur"] (+ [data-undraw="in,dur"])      trazo SVG que se dibuja
 *   [data-on="tiempo"]                       recibe la clase .on desde ese tiempo
 *   rect.mf-follow                           copia la geometría de la forma (un borde, un sello)
 *
 * scripts/mf.py lee estos mismos atributos para auditar la lectura y sacar el mapa de sonido:
 * si se cambia el significado de uno aquí, se cambia allá.
 */
(function () {
  "use strict";

  const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const eo3 = (x) => 1 - Math.pow(1 - x, 3);
  const ei3 = (x) => x * x * x;
  const eio3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const eoExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
  const eio5 = (x) => (x < 0.5 ? 16 * Math.pow(x, 5) : 1 - Math.pow(-2 * x + 2, 5) / 2);
  const DIRS = { "push-up": [0, 1], "push-down": [0, -1], "push-left": [1, 0], "push-right": [-1, 0] };
  // Respuesta al escalón de un resorte, en forma cerrada. Un valor que cambia de destino varias
  // veces es la suma de un resorte por cambio, así sigue siendo función pura del tiempo.
  function spr(tau, w, z) {
    if (tau <= 0) return 0;
    if (z >= 1) return 1 - Math.exp(-w * tau) * (1 + w * tau);
    const wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + (z * w / wd) * Math.sin(wd * tau));
  }
  const num = (v, d) => (v === undefined || v === null || v === "" ? d : +v);
  const list = (s) => String(s).split(",").map((v) => +v.trim());
  const px = (v) => v.toFixed(2) + "px";
  const SVG = "http://www.w3.org/2000/svg";

  // Segundos. Son las mismas constantes que usa scripts/mf.py.
  // HOLD: la forma espera a que el barrido se lleve el contenido viejo antes de cambiar de
  // tamaño. Si cambian a la vez, el texto viejo queda rebanado dentro de una forma que se encoge.
  const K0 = { RISE: 0.45, EXIT: 0.22, WIPE: 0.18, HOLD: 0.15, IN_DELAY: 0.28, IN_DUR: 0.28, PRESS: 0.09, PUSH: 0.7 };

  function run(o) {
    // o.k cambia los tiempos de esta composición (por ejemplo un barrido más lento)
    const K = Object.assign({}, K0, o.k || {});
    const ENTRA = document.querySelector('[data-composition-id="' + o.id + '"]').dataset.entra;
    if (ENTRA) K.IN_DELAY = +ENTRA - K.IN_DUR;
    const id = o.id;
    const sel = '[data-composition-id="' + id + '"]';
    const root = document.querySelector(sel);
    const $$ = (s, el) => Array.from((el || root).querySelectorAll(s));
    const W = +root.dataset.width, H = +root.dataset.height;
    const BEAT = 60 / num(root.dataset.bpm, 60);
    const DUR = +root.dataset.duration;
    const T = (b) => b * BEAT;
    const LOOP = root.dataset.loop !== undefined;

    const css = document.createElement("style");
    css.textContent = [
      " .mf-scene{position:absolute;inset:0;visibility:hidden}",
      " .mf-stage, .mf-cam{position:absolute;inset:0}",
      " .mf-geo{position:absolute;inset:0;width:100%;height:100%;overflow:visible}",
      " .mf-shape{stroke-width:1.5}",
      " .mf-clip{position:absolute;visibility:hidden}",
      " .mf-panel{position:absolute;left:0;top:0;box-sizing:border-box;display:flex}",
      " .mf-r{display:block;overflow:hidden;padding-bottom:.08em}",
      " .mf-i{display:block}",
      " .mf-cursor{position:absolute;left:0;top:0;transform-origin:0 0;z-index:9}",
    ].map((r) => ":where(" + sel + ")" + r).join("\n");
    root.appendChild(css);

    // ── escenas ────────────────────────────────────────────────────
    const scenes = $$(".mf-scene").map((el) => ({
      el, tin: T(+el.dataset.in), tout: T(+el.dataset.out), cut: el.dataset.cut !== undefined,
      enter: DIRS[el.dataset.enter] || null,
    }));

    // Lo que termina justo cuando termina su escena no se vacía si la siguiente entra empujando:
    // la escena se va entera, con su contenido, mientras dura el paneo.
    const holdFor = (el, out) => {
      const sc = el.closest(".mf-scene");
      if (!sc) return 0;
      const i = scenes.findIndex((s) => s.el === sc), nx = scenes[i + 1];
      return nx && nx.enter && Math.abs(T(+out) - scenes[i].tout) < 1e-6 ? K.PUSH + 0.05 : 0;
    };

    // ── el escenario: una forma, muchos estados ────────────────────
    const stage = root.querySelector(".mf-stage");
    let S = [], cam = null, shOld, shNew, wipeRect, follow = [], panels = [], cursors = [], CLICKS = [];
    let CX = W / 2, CY = H / 2, PUSH = 0, FOLLOW = 0, GLIDE = 13;
    // [frecuencia, amortiguación] del ancho y del alto. "firme" llega sin pasarse.
    // [ancho, alto, radio, viaje]. La forma viaja a su propio paso; la cámara la sigue al suyo.
    const SP = { firme: [[30, 1], [26, 1], 24, 14], suave: [[15, 1], [13, 1], 13, 11] }[root.dataset.spring] || [[26, 0.72], [21, 0.8], 24, 14];
    if (stage) {
      CX = num(stage.dataset.cx, W / 2); CY = num(stage.dataset.cy, H / 2); PUSH = num(stage.dataset.push, 0);
      FOLLOW = num(stage.dataset.follow, 0); GLIDE = num(stage.dataset.glide, 13);
      cam = stage.querySelector(".mf-cam");
      cam.style.transformOrigin = CX + "px " + CY + "px";
      let geo = stage.querySelector(".mf-geo");
      if (!geo) { geo = document.createElementNS(SVG, "svg"); geo.setAttribute("class", "mf-geo"); cam.insertBefore(geo, cam.firstChild); }
      geo.setAttribute("viewBox", "0 0 " + W + " " + H);
      const mk = (tag, cls) => { const e = document.createElementNS(SVG, tag); if (cls) e.setAttribute("class", cls); return e; };
      const clip = mk("clipPath"); clip.id = "mf-wipe-" + id; clip.setAttribute("clipPathUnits", "userSpaceOnUse");
      wipeRect = mk("rect"); clip.appendChild(wipeRect);
      shOld = mk("rect", "mf-shape"); shNew = mk("rect", "mf-shape"); shNew.setAttribute("clip-path", "url(#" + clip.id + ")");
      follow = $$(".mf-follow", geo);
      // lo que el autor dibujó en el SVG queda debajo de la forma; los .mf-follow, encima
      const before = follow.length ? follow[0] : null;
      [clip, shOld, shNew].forEach((e) => geo.insertBefore(e, before));

      S = $$(".mf-panel", stage).map((el) => {
        const d = el.dataset, w = +d.w, h = +d.h;
        // Dos recortes: la caja de afuera sigue a la forma (con sus esquinas) y el panel de
        // adentro lleva el barrido. Con uno solo, el contenido se escapa por las esquinas.
        const box = document.createElement("div"); box.className = "mf-clip";
        el.parentNode.insertBefore(box, el); box.appendChild(el);
        const x = num(d.x, CX), y = num(d.y, CY);
        box.style.width = w + "px"; box.style.height = h + "px";
        box.style.left = (x - w / 2) + "px"; box.style.top = (y - h / 2) + "px";
        el.style.width = w + "px"; el.style.height = h + "px";
        const fill = d.fill || "var(--mf-panel, #121216)";
        return { el, box, b: +d.in, out: +d.out, x, y, w, h, r: num(d.r, 24), z: num(d.zoom, 1), fill, line: d.line || fill,
                 actor: d.actor || "", click: d.click ? list(d.click) : null, move: d.move ? list(d.move) : null,
                 taps: d.tap ? d.tap.split(";").map(list) : [],
                 aside: d.aside ? list(d.aside) : null, empty: el.children.length === 0, hold: holdFor(el, d.out) };
      });
      panels = S.filter((s) => !s.empty);

      // Un cursor por personaje. Cada estado dice quién lo provoca (data-actor): ese cursor viaja
      // al punto del clic, y sus toques dentro del estado (data-tap) no cambian la forma.
      cursors = $$(".mf-cursor", stage).map((el) => {
        const actor = el.dataset.actor || "";
        const rest = el.dataset.rest ? list(el.dataset.rest) : stage.dataset.rest ? list(stage.dataset.rest) : [CX + 360, CY + 280];
        const moves = [], clicks = [];
        let last = -1e9;
        const hit = (at, x, y, mv) => {
          const m = mv || [Math.max(last + 0.5, at - 2.4), at - 0.4];
          moves.push({ a: m[0], b: m[1], x, y }); clicks.push(at); last = at;
        };
        S.forEach((p) => {
          if (p.actor !== actor) return;
          if (p.click) hit(p.b, p.click[0], p.click[1], p.move);
          p.taps.forEach((k) => hit(k[0], k[1], k[2]));
          if (p.aside) { const a = Math.max(last, p.b) + 0.4; moves.push({ a, b: a + 1.6, x: p.aside[0], y: p.aside[1] }); last = a + 1.6; }
        });
        // en un loop el cursor vuelve a donde empezó, quieto, antes del último cuadro
        if (LOOP && moves.length) moves.push({ a: last + 0.3, b: Math.min(last + 2, DUR / BEAT - 0.5), x: rest[0], y: rest[1] });
        return { el, rest, moves, clicks };
      });
      CLICKS = [].concat.apply([], cursors.map((c) => c.clicks));
    }

    function shapeAt(t) {
      let x = S[0].x, y = S[0].y, w = S[0].w, h = S[0].h, r = S[0].r, z = S[0].z, cur = 0;
      let fx = x, fy = y;   // a dónde mira la cámara: va detrás de la forma, más despacio
      for (let i = 1; i < S.length; i++) {
        const tau = t - T(S[i].b);
        if (tau <= 0) break;
        const p = S[i - 1], n = S[i], m = tau - K.HOLD;
        // el ancho llega antes que el alto: el borde que guía se estira primero
        w += (n.w - p.w) * spr(m, SP[0][0], SP[0][1]);
        h += (n.h - p.h) * spr(m, SP[1][0], SP[1][1]);
        r += (n.r - p.r) * spr(m, SP[2], 1);
        // viajar de un lado al otro es más lento que cambiar de tamaño, y nunca rebota
        x += (n.x - p.x) * spr(m, SP[3], 1);
        y += (n.y - p.y) * spr(m, SP[3], 1);
        fx += (n.x - p.x) * spr(m, GLIDE, 1);
        fy += (n.y - p.y) * spr(m, GLIDE, 1);
        // la cámara se acerca para que cada estado llene el cuadro, más lento que la forma
        z += (n.z - p.z) * spr(tau, GLIDE, 1);
        cur = i;
      }
      // la presión del clic: se hunde un instante antes y se suelta con el cambio
      let press = 0;
      for (const b of CLICKS) {
        const tau = t - T(b);
        if (tau >= -K.PRESS && tau < 0) press -= 0.035 * eo3((tau + K.PRESS) / K.PRESS);
        else if (tau >= 0) press -= 0.035 * Math.exp(-30 * tau);
      }
      return { x, y, fx, fy, w: w * (1 + press), h: h * (1 + press), r, z, cur, scale: 1,
               wipe: cur ? eio3(c01((t - T(S[cur].b)) / K.WIPE)) : 1 };
    }

    function cursorAt(c, t) {
      let x = c.rest[0], y = c.rest[1];
      for (const m of c.moves) {
        const a = T(m.a), b = T(m.b);
        if (t <= a) break;
        const p = eio3(c01((t - a) / (b - a)));
        x += (m.x - x) * p; y += (m.y - y) * p;
      }
      let s = 1;
      for (const b of c.clicks) {
        const tau = t - T(b);
        if (tau >= -K.PRESS && tau < 0) s -= 0.2 * eo3((tau + K.PRESS) / K.PRESS);
        else if (tau >= 0 && tau < 0.25) s -= 0.2 * (1 - eo3(tau / 0.25));
      }
      return { x, y, s };
    }

    // ── texto que sube por una línea de máscara ────────────────────
    const risers = $$("[data-in]").filter((el) => !el.matches(".mf-panel, .mf-scene")).map((el) => {
      let inner = el.firstElementChild;
      if (!inner || !inner.classList.contains("mf-i") || el.childNodes.length !== 1) {
        inner = document.createElement("span"); inner.className = "mf-i";
        while (el.firstChild) inner.appendChild(el.firstChild);
        el.appendChild(inner);
      }
      el.classList.add("mf-r");
      const own = el.dataset.out !== undefined;
      if (own) el.style.opacity = "0";
      return { el, inner, tin: T(+el.dataset.in), tout: own ? T(+el.dataset.out) + holdFor(el, el.dataset.out) : null };
    });

    // ── piezas declarativas ────────────────────────────────────────
    const typed = $$("[data-type]").map((el) => {
      // el elemento que se teclea es una hoja: si además llevara data-in, se borraría su máscara
      if (el.dataset.in !== undefined) console.warn("motionforge: data-type y data-in no van en el mismo elemento", el);
      const [a, d] = list(el.dataset.type), full = el.textContent;
      el.textContent = "";
      return { el, full, t0: T(a), dur: T(d), caret: el.parentNode.querySelector(".mf-caret") };
    });
    const counts = $$("[data-count]").map((el) => {
      const [to, a, d] = list(el.dataset.count);
      return { el, from: num(el.dataset.from, 0), to, t0: T(a), dur: T(d), pad: num(el.dataset.pad, 0) };
    });
    const draws = $$("[data-draw]").map((el) => {
      const [a, d] = list(el.dataset.draw), u = el.dataset.undraw ? list(el.dataset.undraw) : null;
      el.setAttribute("pathLength", "1"); el.style.strokeDasharray = "1 2";
      return { el, t0: T(a), dur: T(d), u0: u ? T(u[0]) : null, udur: u ? T(u[1]) : 0 };
    });
    const flags = $$("[data-on]").map((el) => ({ el, at: T(+el.dataset.on) }));

    // ── un cuadro ──────────────────────────────────────────────────
    function render(t) {
      t = c01(t / DUR) * DUR;

      for (let i = 0; i < scenes.length; i++) {
        const s = scenes[i], nx = scenes[i + 1];
        const on = t >= s.tin && t < s.tout + (nx && nx.enter ? K.PUSH : K.WIPE);
        s.el.style.visibility = on ? "visible" : "hidden";
        if (!on) continue;
        // Una escena con data-enter no se corta ni se barre: empuja a la anterior fuera del cuadro,
        // las dos moviéndose juntas, como un paneo.
        let tx = 0, ty = 0;
        if (s.enter && t < s.tin + K.PUSH) { const q = 1 - eio5(c01((t - s.tin) / K.PUSH)); tx = s.enter[0] * q; ty = s.enter[1] * q; }
        else if (nx && nx.enter && t >= nx.tin) { const q = eio5(c01((t - nx.tin) / K.PUSH)); tx = -nx.enter[0] * q; ty = -nx.enter[1] * q; }
        s.el.style.transform = tx || ty ? "translate(" + (tx * 100).toFixed(4) + "%," + (ty * 100).toFixed(4) + "%)" : "none";
        const p = s.tin <= 0 || s.cut || s.enter ? 1 : eio3(c01((t - s.tin) / K.WIPE));
        s.el.style.clipPath = p >= 1 ? "none" : "inset(0 0 " + ((1 - p) * 100).toFixed(3) + "% 0)";
      }

      let g = null;
      if (S.length) {
        g = shapeAt(t);
        if (o.before) o.before(t, g);
        const zoom = g.z * (1 + PUSH * (1 - Math.cos(2 * Math.PI * t / DUR)) / 2);
        // con data-follow la cámara va hacia donde está la forma: quien actúa llena el cuadro
        // y el otro personaje se sale por el borde
        cam.style.transform = "translate(" + px((CX - g.fx) * FOLLOW * zoom) + "," + px((CY - g.fy) * FOLLOW * zoom) + ") scale(" + zoom.toFixed(5) + ")";
        const w = g.w * g.scale, h = g.h * g.scale;
        const rx = Math.max(0, Math.min(g.r * g.scale, w / 2, h / 2));
        const x0 = g.x - w / 2, y0 = g.y - h / 2;
        for (const el of [shOld, shNew].concat(follow)) {
          el.setAttribute("x", x0.toFixed(2)); el.setAttribute("y", y0.toFixed(2));
          el.setAttribute("width", w.toFixed(2)); el.setAttribute("height", h.toFixed(2));
          el.setAttribute("rx", rx.toFixed(2));
        }
        // el color no se funde: el del estado nuevo baja barriendo al anterior y se lleva su contenido
        const prev = S[Math.max(0, g.cur - 1)], next = S[g.cur];
        shOld.style.fill = prev.fill; shOld.style.stroke = prev.line;
        shNew.style.fill = next.fill; shNew.style.stroke = next.line;
        const lineY = y0 + h * g.wipe;
        wipeRect.setAttribute("x", (x0 - 4).toFixed(2)); wipeRect.setAttribute("y", (y0 - 4).toFixed(2));
        wipeRect.setAttribute("width", (w + 8).toFixed(2));
        wipeRect.setAttribute("height", (g.wipe >= 1 ? h + 8 : Math.max(0, lineY - y0 + 4)).toFixed(2));

        for (const s of panels) {
          const tin = T(s.b), tout = T(s.out) + s.hold;
          const on = t >= tin && t < tout + K.WIPE;
          s.box.style.visibility = on ? "visible" : "hidden";
          if (!on) continue;
          const pIn = eo3(c01((t - tin - K.IN_DELAY) / K.IN_DUR));
          // la caja está donde vive su estado; la forma puede venir o irse de otro lado
          const bl = s.x - s.w / 2, bt = s.y - s.h / 2;
          const il = Math.max(0, x0 - bl), ir = Math.max(0, bl + s.w - (x0 + w));
          const it = Math.max(0, y0 - bt), ib = Math.max(0, bt + s.h - (y0 + h));
          s.box.style.clipPath = "inset(" + px(it) + " " + px(ir) + " " + px(ib) + " " + px(il) + " round " + px(rx) + ")";
          const top = t >= tout ? Math.max(0, lineY - bt) : 0;
          s.el.style.clipPath = "inset(" + px(top) + " 0 " + px(s.h * (1 - pIn)) + " 0)";
        }

        for (const k of cursors) {
          const c = cursorAt(k, t);
          k.el.style.transform = "translate(" + px(c.x) + "," + px(c.y) + ") scale(" + (c.s * num(o.cursorScale, 1.3) / zoom).toFixed(4) + ")";
        }
        g.zoom = zoom; g.rx = rx; g.left = x0; g.top = y0; g.pw = w; g.ph = h;
      }

      for (const r of risers) {
        let y = (1 - eoExpo(c01((t - r.tin) / K.RISE))) * 110;
        if (r.tout !== null) {
          y -= ei3(c01((t - (r.tout - K.EXIT)) / K.EXIT)) * 110;
          r.el.style.opacity = t >= r.tin && t < r.tout ? "1" : "0";
        }
        r.inner.style.transform = "translateY(" + y.toFixed(3) + "%)";
      }

      for (const k of typed) {
        const n = Math.floor(c01((t - k.t0) / k.dur) * k.full.length + 1e-6);
        const txt = k.full.slice(0, n);
        if (k.el.textContent !== txt) k.el.textContent = txt;
        // el cursor de texto parpadea a golpes, no se funde
        if (k.caret) k.caret.style.opacity = n < k.full.length || Math.floor((t - k.t0 - k.dur) / 0.25) % 2 === 0 ? "1" : "0";
      }
      for (const k of counts) {
        const v = String(Math.floor(k.from + (k.to - k.from) * c01((t - k.t0) / k.dur) + 1e-6)).padStart(k.pad, "0");
        if (k.el.textContent !== v) k.el.textContent = v;
      }
      for (const k of draws) {
        let p = eo3(c01((t - k.t0) / k.dur));
        if (k.u0 !== null) p *= 1 - ei3(c01((t - k.u0) / k.udur));
        k.el.style.strokeDashoffset = (1 - p).toFixed(4);
        k.el.style.opacity = p > 0 ? "1" : "0";
      }
      for (const k of flags) k.el.classList.toggle("on", t >= k.at);

      if (o.frame) o.frame(t, { T, shape: g, root, DUR, BEAT });
    }

    const clock = {};
    let now = 0;
    Object.defineProperty(clock, "t", { get: () => now, set: (v) => { now = v; render(v); } });
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(clock, { t: 0 }, { t: DUR, duration: DUR, ease: "none" }, 0);
    render(0);
    // El lint de HyperFrames es estático: quiere ver el registro escrito en la composición.
    // Por eso run() devuelve el timeline y la composición hace window.__timelines[id] = ...
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
    return tl;
  }

  window.MF = { run, spr, c01, eo3, ei3, eio3, eio5, eoExpo, K: K0 };
})();
