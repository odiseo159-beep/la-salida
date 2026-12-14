// La lectura de salida.
//
// Decisión de diseño: NO hay un puntaje de 0 a 100. Un puntaje inventado esconde
// de dónde sale el número y es justo lo que el track castiga. En su lugar esto
// devuelve hallazgos con nombre: cada uno trae su valor, el umbral con el que se
// comparó, y de qué endpoint salió. El titular es el peor hallazgo, no un promedio.
//
// Idioma: cada hallazgo trae `datos`, los números crudos con los que la app arma
// su propia frase en el idioma que quiera. `titular` y `detalle` vienen en
// español como comodidad para leer la respuesta con curl y para el README; la
// app NO los usa.

// Debajo de esto mandan los compradores: el espejo de vendedores.atencion. No va
// en UMBRALES porque no decide ningún nivel, solo las palabras.
const MINIMO_PAREJO = 0.45;

export const UMBRALES = {
  // Tu salida como porcentaje de la reserva total del pool.
  salidaVsPool: { alarma: 0.10, atencion: 0.02 },
  // Tu salida como porcentaje de lo que el pool movió DE VERDAD en 24 h.
  // Separado de salidaVsPool a propósito: la reserva dice si cabes, el volumen
  // dice si hay con quién. Un pool puede tener reserva de sobra y ningún
  // comprador, y ahí "cabe" no significa "sale".
  salidaVsVolumen: { alarma: 0.50, atencion: 0.15 },
  // Porcentaje de vendedores únicos sobre el total de participantes únicos.
  vendedores: { alarma: 0.60, atencion: 0.55, saltoMinimo: 0.10 },
  // Liquidez retirada neta en 24 h, como porcentaje de la reserva de hoy.
  liquidezRetirada: { alarma: 0.25, atencion: 0.10, minimo: 0.001 },
  // Porcentaje del suministro en las 10 mayores billeteras.
  concentracion: { alarma: 0.50, atencion: 0.30 },
  // Para avisar de "la misma billetera que puso la liquidez la retiró", el
  // retiro tiene que ser grande respecto de la reserva. Sin este piso avisaría
  // de cualquier proveedor de liquidez que rebalancea, que es casi todos.
  mismoQuePuso: { minimoSobreReserva: 0.05 },
  // Edad del pool.
  edadHoras: { atencion: 24 },
  // Apagón: operaciones de las últimas 6 h contra el ritmo que marcan las 24 h.
  // Tres condiciones, no una. El ritmo solo no alcanza: un pool con 1.600
  // operaciones en 6 horas sigue vivo aunque su ritmo haya caído al 6 %, así
  // que hace falta un piso ABSOLUTO. Y un pool de menos de 24 h se compararía
  // contra su propio estallido de lanzamiento, que no es justo.
  apagon: {
    ritmoAlarma: 0.10,
    ritmoAtencion: 0.25,
    operacionesMaximas6: 100,
    operacionesMinimas24: 2000,
    edadMinimaHoras: 24,
  },
};

// DEX de producto constante, donde la reserva total sí dice algo de la profundidad.
// En los de liquidez concentrada la reserva NO se traduce así, y por eso ahí no
// estimamos impacto: decimos que no podemos.
// Ids verificados contra /networks/solana/dexes. Ojo: en Solana `orca` son
// Whirlpools y `meteora` es DLMM — las dos son concentradas, no producto
// constante. `meteora-damm-v2` es un id APARTE de `meteora`.
const DEX_PRODUCTO_CONSTANTE = new Set([
  "pumpswap",
  "pump-fun",
  "raydium",
  "meteora-damm-v2",
  "fluxbeam",
  "saros-amm",
  "raydium-launchlab",
]);

// Los únicos DEX de Solana con eventos de liquidez en CoinGecko. Cualquier otro
// devuelve 400, y eso es un hecho sobre el pool, no una falla.
// De donde sale cada numero.
//
// Va en datos estructurados y no en prosa por dos razones. Una: la frase la
// escribe la app, en el idioma de quien mira, y una fuente en espanol se veria
// en espanol tambien en ingles. Dos: los nombres de endpoint y de campo son los
// de la documentacion, iguales en todo idioma, asi que un juez puede tomar esta
// cadena, ir al endpoint y verificar el numero.
//
// `plan` dice que plan hace falta; sin el, el hallazgo no aparece y en su lugar
// va un faltante que lo explica.
const FUENTE = {
  poolsMulti: (campos) => ({
    endpoint: "/networks/{network}/pools/multi/{addresses}",
    campos,
  }),
  eventos: (campos) => ({
    endpoint: "/networks/{network}/pools/{pool_address}/liquidity_events",
    campos,
    plan: "analyst",
  }),
  topHolders: (campos) => ({
    endpoint: "/networks/{network}/tokens/{token_address}/top_holders",
    campos,
    plan: "analyst",
  }),
};

export const DEX_CON_EVENTOS = new Set(["pumpswap", "meteora-damm-v2"]);

// Orden de importancia para elegir el titular. Lo primero manda.
// `mismo_que_puso_retiro` y `liquidez_retirada` van DESPUÉS de lo demás a
// propósito. `liquidez_retirada` ya se contrastó con la cadena (14-dic-2026: la
// transacción que cita existe y ejecuta RemoveAllLiquidity), pero solo en nivel
// info; y `mismo_que_puso_retiro` aún no ha aparecido en un pool real.
const PRIORIDAD = [
  "se_apago",
  "salida_vs_pool",
  "salida_vs_volumen",
  "pool_inactivo",
  "concentracion",
  "presion_de_venta",
  "mismo_que_puso_retiro",
  "liquidez_retirada",
  "edad_del_pool",
  "tamano_pool",
];

const nivelPeor = (a, b) => {
  const orden = { info: 0, atencion: 1, alarma: 2 };
  return orden[b] > orden[a] ? b : a;
};

function pct(n) {
  return `${(n * 100).toFixed(n < 0.01 ? 2 : 1)}%`;
}

// Conteos: el mismo agrupado que `miles()` de Textos.kt y de construir.mjs, para que
// la misma frase diga la misma cifra en el JSON, en la pantalla y en el video.
//
// Tolera nulo porque el resto del archivo ya lo hace: `datos` coerciona con
// `Number(x ?? 0)` y `elegirVentana` también, de modo que una ventana se elige
// si la muestra alcanza aunque le falte un campo. Formatear ese campo directo
// sería la única línea del archivo que da por hecho que está. Un `?? 0` menos
// no es un bug visible: es un throw dentro de un hallazgo.
// Cuánto lleva vivo un pool, en palabras. Lo usan `edad_del_pool` y
// `salida_vs_volumen`: si cada uno redondeara a su manera, la misma pantalla
// podría decir "8 hours" en una ficha y "7 hours" en la de al lado.
/**
 * Qué parte del suministro tienen las 10 mayores billeteras, en tanto por uno.
 *
 * Exportada porque la necesitan tres sitios: el hallazgo `concentracion`, el
 * poller cuando toma la foto, y la ruta que arma el punto de AHORA de la
 * historia. Tres copias de esta suma es como la serie empieza a no cuadrar
 * consigo misma.
 *
 * Devuelve null —no 0— cuando no hay holders: 0 se leería como "nadie tiene
 * nada", que es imposible.
 */
export function top10De(holders) {
  if (!holders?.holders?.length) return null;
  const suma = holders.holders
    .slice(0, 10)
    .reduce((s, h) => s + (Number(h.percentage ?? h.percentage_of_supply ?? 0) || 0), 0) / 100;
  return suma > 0 ? suma : null;
}

function vivido(horas) {
  // El singular importa: un pool de 70 minutos sale redondeado a 1, y "1 hours
  // old" se lee en dos fichas a la vez (`edad_del_pool` y `salida_vs_volumen`).
  const unidad = (n, palabra) => `${n} ${palabra}${n === 1 ? "" : "s"}`;
  // Por debajo de medio minuto el redondeo da 0, y "born 0 minutes ago" se lee
  // roto. En `nuevos` hay pools de dos minutos, asi que esto se alcanza.
  if (horas * 3600 < 30) return "less than a minute";
  if (horas < 1) return unidad(Math.round(horas * 60), "minute");
  if (horas < 48) return unidad(Math.round(horas), "hour");
  return unidad(Math.round(horas / 24), "day");
}

function miles(n) {
  return Number(n ?? 0).toLocaleString("en-US");
}

function usd(n) {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(2)}`;
}

/**
 * @param {object} pool        de cg.pool() o cg.tokenPools()
 * @param {object} opciones
 * @param {number} [opciones.posicionUsd]  cuánto quieres sacar, en USD
 * @param {object} [opciones.eventos]      de cg.liquidityEvents()
 * @param {object} [opciones.holders]      de cg.topHolders()
 * @param {Date}   [opciones.ahora]
 */
export function lecturaDeSalida(pool, opciones = {}) {
  const { posicionUsd = null, eventos = null, holders = null, ahora = new Date() } = opciones;
  const hallazgos = [];
  const faltantes = [];

  // ---- 1. Tu salida contra el tamaño del pool ----
  if (posicionUsd && pool.reserveUsd) {
    const share = posicionUsd / pool.reserveUsd;
    const u = UMBRALES.salidaVsPool;
    const level = share >= u.alarma ? "alarma" : share >= u.atencion ? "atencion" : "info";
    const esProductoConstante = DEX_PRODUCTO_CONSTANTE.has(pool.dex ?? "");
    hallazgos.push({
      id: "salida_vs_pool",
      level,
      titular:
        level === "info"
          ? `Your exit is ${pct(share)} of the pool. It fits.`
          : `Your exit is ${pct(share)} of the entire pool.`,
      detalle: `You want to take out ${usd(posicionUsd)} from a pool holding ${usd(pool.reserveUsd)} in all.`,
      valor: share,
      umbral: u,
      datos: { posicionUsd, reservaUsd: pool.reserveUsd, share, dex: pool.dex },
      // El impacto estimado solo tiene sentido en producto constante.
      impactoEstimado: esProductoConstante ? share / (share + 0.5) : null,
      impactoNota: esProductoConstante
        ? "A constant-product estimate, not a quote. The real figure comes from quoting the swap."
        : `${pool.dex ?? "this DEX"} uses concentrated liquidity: the total reserve does not tell you the depth at today's price. We do not estimate impact.`,
      fuente: FUENTE.poolsMulti(["reserve_in_usd"]),
    });
  } else if (pool.reserveUsd) {
    hallazgos.push({
      id: "tamano_pool",
      level: "info",
      titular: `The pool holds ${usd(pool.reserveUsd)}.`,
      detalle: "Tell us how much you want out and we'll tell you what share of the pool that is.",
      valor: pool.reserveUsd,
      datos: { reservaUsd: pool.reserveUsd },
      fuente: FUENTE.poolsMulti(["reserve_in_usd"]),
    });
  }

  // La edad se calcula aquí arriba porque la usan dos hallazgos: este y el
  // apagón. Antes vivía junto al apagón; subió al necesitarla el de volumen.
  const edadHoras = pool.createdAt
    ? (ahora.getTime() - new Date(pool.createdAt).getTime()) / 3_600_000
    : null;

  // ---- 1b. Tu salida contra lo que de verdad se movió ----
  //
  // La reserva mide PROFUNDIDAD; el volumen mide DEMANDA. Son dos preguntas y
  // se contestan por separado. En un pool real de la muestra —$4.25M de reserva
  // y $259k de volumen en 24 h— una salida de $100k es el 2.4 % de la reserva y
  // el 39 % del día: el hallazgo anterior diría "cabe" y tendría razón, y aun
  // así no hay con quién.
  //
  // `share` es a la vez la fracción del día y los días que tardarías si fueras
  // el único vendiendo. Es un cociente, no un pronóstico, y por eso lleva
  // `supuesto` escrito al lado, igual que `impactoNota` en el hallazgo anterior.
  // El día contra el que se mide es el MENOR entre lo que se movió en 24 h y lo
  // que implica el ritmo de las últimas 6. Sin eso este hallazgo contradecía a
  // `se_apago` en la misma pantalla: aquel dice "el volumen de 24 h no te dice
  // si puedes salir hoy" y este dividía por ese mismo volumen y contestaba
  // "there is room". Tomar el menor nunca suena más optimista que el presente,
  // y en un pool estable los dos números casi coinciden, así que no cambia nada
  // donde no hace falta.
  //
  // Se distingue "no vino h6" de "h6 es cero": si no vino, no hay con qué
  // corregir y se usa el día entero; si es cero, el pool se detuvo y el día
  // queda en cero, con lo que el hallazgo desaparece. Ahí hablan `se_apago` o
  // `pool_inactivo`, y eso no es suerte: las tres ventanas cortas que puede
  // elegir `elegirVentana` (m5, h1, h6) caen todas dentro de las últimas 6
  // horas, así que con volumen de 6 h en cero ninguna tiene muestra, la ventana
  // sale null y `pool_inactivo` dispara por el `else if (!ventana)`.
  // Dividir por cero no se intenta.
  //
  // Y por debajo de 24 h de vida el pool no tiene un día: su `volume_usd.h24`
  // es TODO lo que lleva movido. El cociente sigue siendo verdad —de hecho es
  // el más duro de los dos, porque el denominador es la vida entera del pool—
  // pero llamarlo "a day" sería mentira. Así que lo que cambia es la frase, no
  // el número: dice "since it opened". Y en esa rama no existe el "There is
  // room": tranquilizar con tres horas de datos es el mismo error que ya
  // cometí una vez contra `se_apago`.
  //
  // El `min` se queda a TODA edad, y eso es deliberado. Solo puede BAJAR el
  // denominador, así que nunca suena más optimista que el presente y no hay
  // estallido de lanzamiento que extrapolar hacia arriba; por debajo de 6 h de
  // vida h6 es h24 y la regla queda inerte sola. Quitarlo en los pools jóvenes
  // creaba un salto por reloj: el mismo pool (h24 $2 M, h6 $900, salida
  // $1.000) daba info a las 20 h y atención a las 25, sin que cambiara un solo
  // dato de la cadena. Es la misma línea que ya traza `detectarApagon`: su
  // rama de alarma es ciega a la edad porque es un hecho absoluto, y solo la
  // de atención, que sí compara contra el día, exige `edadMinimaHoras`.
  const volumen24 = Number(pool.volumeUsd?.h24 ?? 0);
  const crudo6 = pool.volumeUsd?.h6;
  const ritmo6 = crudo6 === undefined || crudo6 === null ? null : Number(crudo6) * 4;
  const volumenDia = ritmo6 === null ? volumen24 : Math.min(volumen24, ritmo6);
  const porRitmo = ritmo6 !== null && ritmo6 < volumen24;
  const desdeQueAbrio = edadHoras !== null && edadHoras < UMBRALES.apagon.edadMinimaHoras;
  // Cuando el denominador ES la vida entera del pool, la frase lo nombra así.
  // Si manda el ritmo de 6 h, el denominador es un día proyectado aunque el
  // pool no haya vivido uno, y entonces la frase sigue hablando de día: lo que
  // cambia es que el otro número se presenta como "lo que lleva movido".
  const vidaEntera = desdeQueAbrio && !porRitmo;
  if (posicionUsd && volumenDia > 0) {
    const share = posicionUsd / volumenDia;
    const u = UMBRALES.salidaVsVolumen;
    const level = share >= u.alarma ? "alarma" : share >= u.atencion ? "atencion" : "info";
    // Si la frase cita la edad, `pool_created_at` es una fuente del hallazgo.
    const campos = porRitmo ? ["volume_usd.h6", "volume_usd.h24"] : ["volume_usd.h24"];
    if (desdeQueAbrio) campos.push("pool_created_at");
    hallazgos.push({
      id: "salida_vs_volumen",
      level,
      titular: vidaEntera
        ? share >= 1
          ? "Your exit is more than this pool has traded since it opened."
          : `Your exit is ${pct(share)} of everything this pool has traded since it opened.`
        : share >= 1
          ? "Your exit is more than this pool trades in a day."
          : level === "info" && !desdeQueAbrio
            ? `Your exit is ${pct(share)} of a day's trading. There is room.`
            : `Your exit is ${pct(share)} of everything this pool trades in a day.`,
      detalle: porRitmo
        ? desdeQueAbrio
          ? `You want ${usd(posicionUsd)} out of a pool trading at ${usd(volumenDia)} a day — the pace of the last 6 hours, not the ${usd(volumen24)} it has traded since it opened ${vivido(edadHoras)} ago.`
          : `You want ${usd(posicionUsd)} out of a pool trading at ${usd(volumenDia)} a day — the pace of the last 6 hours, not the ${usd(volumen24)} of the last 24.`
        : desdeQueAbrio
          ? `You want ${usd(posicionUsd)} out of a pool that has traded ${usd(volumenDia)} since it opened ${vivido(edadHoras)} ago. Less than a day old: there is no full day to compare it against.`
          : `You want ${usd(posicionUsd)} out of a pool that moved ${usd(volumenDia)} in 24 hours.`,
      valor: share,
      umbral: u,
      datos: { posicionUsd, volumenDia, volumen24, porRitmo, desdeQueAbrio, edadHoras, share },
      supuesto: vidaEntera
        ? "A ratio over everything the pool has traded, not a day: it assumes you are the only one selling."
        : "A ratio, not a forecast: it assumes you are the only one selling and that the pace holds.",
      fuente: FUENTE.poolsMulti(campos),
    });
  }

  // ---- 2. Quién está vendiendo, y si eso cambió hace poco ----
  // Con pocos participantes el porcentaje no significa nada: un pool con
  // 1 comprador y 0 vendedores en 5 minutos daría "0% vendiendo", que suena
  // tranquilizador y no dice nada. Así que se exige muestra mínima y, si la
  // ventana corta es muy delgada, se usa una más larga.
  const ventana = elegirVentana(pool.transactions);
  const apagon = detectarApagon(pool.transactions, edadHoras);
  if (apagon) {
    // El caso que importa: miles de operaciones en el día y casi ninguna ahora.
    // Quien mira el volumen de 24 h cree que hay salida. Ya no hay.
    hallazgos.push({
      id: "se_apago",
      level: apagon.nivel,
      titular:
        apagon.nivel === "alarma"
          ? `This pool went quiet: ${miles(apagon.operaciones24)} trades in 24 hours and ${miles(apagon.operaciones6)} in the last 6.`
          : `Activity is falling: ${miles(apagon.operaciones6)} trades in 6 hours against the ${miles(Math.round(apagon.esperadas6))} the day's pace implies.`,
      detalle:
        apagon.nivel === "alarma"
          ? `The day's pace implies about ${miles(Math.round(apagon.esperadas6))} in 6 hours. There were ${miles(apagon.operaciones6)}. The 24-hour volume you see says nothing about whether you can get out today.`
          : "It still trades, just slower than a few hours ago. The 24-hour volume will sound better than it is.",
      valor: apagon.ritmo,
      umbral: UMBRALES.apagon,
      datos: {
        operaciones24: apagon.operaciones24,
        operaciones6: apagon.operaciones6,
        esperadas6: Math.round(apagon.esperadas6),
        ritmo: apagon.ritmo,
      },
      fuente: FUENTE.poolsMulti([
        "transactions.h6.buys",
        "transactions.h6.sells",
        "transactions.h24.buys",
        "transactions.h24.sells",
      ]),
    });
  } else if (!ventana) {
    const u24 = Number(pool.transactions?.h24?.unique_traders ?? 0);
    hallazgos.push({
      id: "pool_inactivo",
      level: "atencion",
      titular:
        u24 === 0
          ? "Nobody traded this pool in 24 hours."
          : `Only ${miles(u24)} wallets traded this pool in 24 hours.`,
      detalle:
        "A pool that barely moves is a pool that is hard to leave: there is nobody to buy from you.",
      valor: u24,
      datos: { participantes24: u24 },
      fuente: FUENTE.poolsMulti(["transactions.h24.unique_traders"]),
    });
  }
  if (ventana) {
    const { corto, largo, claveCorta, claveLarga, nombreCorto, nombreLargo, datosCorto, datosLargo } =
      ventana;
    const u = UMBRALES.vendedores;
    const salto = corto - largo;
    const level =
      corto >= u.alarma && salto >= u.saltoMinimo
        ? "alarma"
        : corto >= u.atencion
          ? "atencion"
          : "info";
    hallazgos.push({
      id: "presion_de_venta",
      level,
      titular:
        // "info" solo dice que no hay alerta, no que esten parejos: con 3
        // vendedores y 59 compradores esto afirmaba "are even: 4.8%". Parejo es
        // la franja simetrica a la de atencion, de 45 a 55 %.
        level === "info"
          ? corto < MINIMO_PAREJO
            ? `Buyers outnumber sellers: ${pct(corto)} selling.`
            : `Sellers and buyers are even: ${pct(corto)} selling.`
          : salto >= u.saltoMinimo
            ? `Sellers went from ${pct(largo)} to ${pct(corto)} over ${nombreCorto}.`
            : `${pct(corto)} of those moving are selling.`,
      detalle: `Over ${nombreCorto}: ${miles(datosCorto.sellers)} unique sellers against ${miles(datosCorto.buyers)} buyers. Over ${nombreLargo}: ${miles(datosLargo.sellers)} against ${miles(datosLargo.buyers)}.`,
      valor: corto,
      valorBase: largo,
      umbral: u,
      datos: {
        shareCorto: corto,
        shareLargo: largo,
        ventanaCorta: claveCorta,
        ventanaLarga: claveLarga,
        vendedoresCorto: Number(datosCorto.sellers ?? 0),
        compradoresCorto: Number(datosCorto.buyers ?? 0),
        vendedoresLargo: Number(datosLargo.sellers ?? 0),
        compradoresLargo: Number(datosLargo.buyers ?? 0),
      },
      fuente: FUENTE.poolsMulti([
        `transactions.${claveCorta}.buyers`,
        `transactions.${claveCorta}.sellers`,
        `transactions.${claveLarga}.buyers`,
        `transactions.${claveLarga}.sellers`,
      ]),
    });
  }

  // ---- 3. Edad del pool ----
  if (edadHoras !== null) {
    const horas = edadHoras;
    const level = horas < UMBRALES.edadHoras.atencion ? "atencion" : "info";
    hallazgos.push({
      id: "edad_del_pool",
      level,
      titular:
        horas < 1
          ? `The pool was born ${vivido(horas)} ago.`
          : `The pool is ${vivido(horas)} old.`,
      detalle:
        level === "atencion"
          ? "A pool under a day old has no history to compare it against."
          : "There is enough history to compare.",
      valor: horas,
      umbral: UMBRALES.edadHoras,
      datos: { horas, creadoEn: pool.createdAt },
      fuente: FUENTE.poolsMulti(["pool_created_at"]),
    });
  }

  // ---- 4. Liquidez retirada: la evidencia dura, con transacción ----
  if (eventos?.unavailable) {
    faltantes.push({
      id: "liquidez_retirada",
      razon: eventos.unavailable,
      explicacion:
        eventos.unavailable === "dex_no_cubierto"
          ? `Liquidity events only exist for PumpSwap and Meteora DAMM v2. This pool is on ${pool.dex ?? "another DEX"}, so we cannot show who removed liquidity or when.`
          : eventos.unavailable === "sin_llave"
            ? "Reading liquidity events needs an Analyst-plan key."
            : eventos.unavailable === "no_en_lote"
              ? "Watching several pools does not request liquidity events: they are one call per pool. Open the pool to check them."
              : eventos.unavailable === "llave_rechazada"
                ? "The key was rejected when asking for liquidity events."
                : "The liquidity events did not answer this time.",
    });
  } else if (eventos?.events?.length) {
    const desde = ahora.getTime() - 24 * 3_600_000;
    const recientes = eventos.events.filter((e) => new Date(e.at).getTime() >= desde);
    const retirado = recientes.filter((e) => e.kind === "remove").reduce((s, e) => s + (e.usd ?? 0), 0);
    const agregado = recientes.filter((e) => e.kind === "add").reduce((s, e) => s + (e.usd ?? 0), 0);
    const neto = retirado - agregado;

    const u = UMBRALES.liquidezRetirada;
    const share = pool.reserveUsd ? neto / pool.reserveUsd : 0;
    // Con piso: en pools reales salía "se retiraron $0.00 netos", que es ruido
    // de redondeo entre proveedores que entran y salen, no una señal.
    if (share >= u.minimo) {
      const level = share >= u.alarma ? "alarma" : share >= u.atencion ? "atencion" : "info";
      const mayor = recientes
        .filter((e) => e.kind === "remove")
        .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
      hallazgos.push({
        id: "liquidez_retirada",
        level,
        titular: `${usd(neto)} of liquidity was removed, net, in 24 hours.`,
        detalle: mayor?.from
          ? `The largest removal was ${usd(mayor.usd)}, by ${mayor.from.slice(0, 4)}…${mayor.from.slice(-4)}.`
          : `Removed ${usd(retirado)}, added ${usd(agregado)}.`,
        valor: share,
        umbral: u,
        datos: {
          netoUsd: neto,
          retiradoUsd: retirado,
          agregadoUsd: agregado,
          reservaUsd: pool.reserveUsd,
          share,
          completo: eventos.completo !== false,
        },
        evidencia: mayor ? { txHash: mayor.txHash, from: mayor.from, at: mayor.at, usd: mayor.usd } : null,
        fuente: FUENTE.eventos(["kind", "volume_in_usd", "tx_hash", "block_timestamp"]),
      });
    }

    // El patrón clásico: quien puso la liquidez es quien la sacó. Cuentan tres
    // cosas, y sin las tres acusaría a cualquier proveedor que rebalancea:
    //  - que la haya puesto ANTES de sacarla;
    //  - que el retiro sea de las últimas 24 h, la misma ventana que el resto;
    //  - que no la haya devuelto después.
    const cuando = (e) => new Date(e.at).getTime();
    const agregados = eventos.events.filter((e) => e.kind === "add" && e.from);
    const laPusoAntes = (r) => agregados.some((a) => a.from === r.from && cuando(a) <= cuando(r));
    const devuelto = (r) =>
      agregados
        .filter((a) => a.from === r.from && cuando(a) > cuando(r))
        .reduce((s, a) => s + (a.usd ?? 0), 0);
    const minimo = (pool.reserveUsd ?? 0) * UMBRALES.mismoQuePuso.minimoSobreReserva;
    const salida = recientes
      .filter(
        (e) =>
          e.kind === "remove" &&
          minimo > 0 &&
          laPusoAntes(e) &&
          (e.usd ?? 0) - devuelto(e) >= minimo,
      )
      .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
    if (salida) {
      hallazgos.push({
        id: "mismo_que_puso_retiro",
        level: "alarma",
        titular: "The same wallet that added the liquidity took it out.",
        detalle: `${salida.from.slice(0, 4)}…${salida.from.slice(-4)} took out ${usd(salida.usd)} on ${new Date(salida.at).toISOString().slice(0, 16).replace("T", " ")} UTC. That is ${pct((salida.usd ?? 0) / (pool.reserveUsd || 1))} of what the pool holds today.`,
        valor: salida.usd,
        datos: {
          usd: salida.usd,
          reservaUsd: pool.reserveUsd,
          share: (salida.usd ?? 0) / (pool.reserveUsd || 1),
          en: salida.at,
        },
        evidencia: { txHash: salida.txHash, from: salida.from, at: salida.at, usd: salida.usd },
        fuente: FUENTE.eventos(["kind", "tx_from_address", "volume_in_usd"]),
      });
    }
  }

  // ---- 5. Concentración ----
  if (holders?.unavailable) {
    faltantes.push({
      id: "concentracion",
      razon: holders.unavailable,
      explicacion:
        holders.unavailable === "sin_llave"
          ? "Reading the top holders needs an Analyst-plan key."
          : holders.unavailable === "no_en_lote"
            ? "Watching several pools does not request concentration: it is one call per pool. Open the pool to check it."
            : holders.unavailable === "no_respondio"
              ? "The top holders did not answer this time."
              : "There is no holder data for this token yet.",
    });
  } else if (holders?.holders?.length) {
    const top10 = top10De(holders);
    if (top10 !== null) {
      const u = UMBRALES.concentracion;
      const level = top10 >= u.alarma ? "alarma" : top10 >= u.atencion ? "atencion" : "info";
      hallazgos.push({
        id: "concentracion",
        level,
        titular: `The 10 largest wallets hold ${pct(top10)} of the supply.`,
        detalle:
          level === "info"
            ? "Not counting the pools. The supply is spread out."
            : "Not counting the pools. If one of them sells, you are leaving behind it.",
        valor: top10,
        umbral: u,
        datos: { top10, cuantos: Math.min(10, holders.holders.length) },
        fuente: FUENTE.topHolders(["holders[].percentage"]),
      });
    }
  }

  const nivel = hallazgos.reduce((acc, h) => nivelPeor(acc, h.level), "info");
  // El titular se elige por importancia del hallazgo, nunca comparando sus
  // valores: están en unidades distintas (horas contra porcentajes) y la
  // comparación numérica hacía que "el pool tiene 218 días" le ganara a
  // "tu salida es 200% del pool".
  //
  // La lista entera sale en ese orden, el peor primero, y no solo el titular:
  // la app elige de aquí su frase grande y la razón de cada fila. Si el orden
  // viviera solo en `titular`, que es prosa, la app tendría que repetirlo.
  const gravedad = { info: 0, atencion: 1, alarma: 2 };
  hallazgos.sort(
    (a, b) =>
      gravedad[b.level] - gravedad[a.level] ||
      PRIORIDAD.indexOf(a.id) - PRIORIDAD.indexOf(b.id),
  );
  const peor = hallazgos[0] ?? null;

  return {
    pool: {
      address: pool.poolAddress,
      name: pool.name,
      dex: pool.dex,
      reserveUsd: pool.reserveUsd,
      baseToken: pool.baseToken,
    },
    nivel,
    titular: peor?.titular ?? "Not enough data to read the exit.",
    hallazgos,
    faltantes,
    medidoEn: ahora.toISOString(),
  };
}

/**
 * Detecta el apagón. Usa NÚMERO DE OPERACIONES, no billeteras únicas: las
 * operaciones se suman linealmente en el tiempo y las billeteras no (la misma
 * billetera aparece en varias ventanas), así que solo las operaciones permiten
 * comparar un ritmo contra otro.
 */
function detectarApagon(transactions, edadHoras) {
  const u = UMBRALES.apagon;
  const h24 = transactions?.h24;
  const h6 = transactions?.h6;
  if (!h24 || !h6) return null;
  const operaciones24 = Number(h24.buys ?? 0) + Number(h24.sells ?? 0);
  const operaciones6 = Number(h6.buys ?? 0) + Number(h6.sells ?? 0);
  if (operaciones24 < u.operacionesMinimas24) return null;
  const esperadas6 = operaciones24 * 0.25;
  if (esperadas6 <= 0) return null;
  const ritmo = operaciones6 / esperadas6;

  // Alarma: se apagó de verdad. No depende del ritmo ni de la edad, sino del
  // hecho absoluto de que ya casi nadie opera. Un pool con 1 operación en 6
  // horas está muerto tenga 3 horas o 3 meses de vida, y el estallido de
  // lanzamiento no es excusa para no decirlo.
  if (ritmo < u.ritmoAlarma && operaciones6 < u.operacionesMaximas6) {
    return { nivel: "alarma", operaciones24, operaciones6, esperadas6, ritmo };
  }
  // Atención: solo cayó el ritmo, y sigue habiendo movimiento. Esta sí es una
  // comparación contra el día, así que un pool recién nacido queda fuera: se
  // estaría comparando contra su propio lanzamiento.
  if (ritmo < u.ritmoAtencion && (edadHoras === null || edadHoras >= u.edadMinimaHoras)) {
    return { nivel: "atencion", operaciones24, operaciones6, esperadas6, ritmo };
  }
  return null;
}

// Participantes únicos mínimos para que el porcentaje de vendedores signifique algo.
const MUESTRA_MINIMA = 20;

const ETIQUETA = { m5: "5 minutes", h1: "1 hour", h6: "6 hours", h24: "24 hours" };

/**
 * Elige el par de ventanas más corto que tenga muestra suficiente.
 * Devuelve null si ninguna la tiene: ese pool casi no se opera.
 */
function elegirVentana(transactions) {
  if (!transactions) return null;
  const pares = [
    ["m5", "h6"],
    ["h1", "h24"],
    ["h6", "h24"],
  ];
  for (const [c, l] of pares) {
    const dc = transactions[c];
    const dl = transactions[l];
    if (!dc || !dl) continue;
    const muestra = Number(dc.buyers ?? 0) + Number(dc.sellers ?? 0);
    if (muestra < MUESTRA_MINIMA) continue;
    const corto = shareVendedores(dc);
    const largo = shareVendedores(dl);
    if (corto === null || largo === null) continue;
    return {
      corto,
      largo,
      // Las llaves crudas de la API (m5, h1, h6, h24) viajan al cliente; las
      // etiquetas en castellano se quedan aqui, para el `detalle` que solo lee
      // quien mira el JSON. La app traduce la llave al idioma de quien mira.
      claveCorta: c,
      claveLarga: l,
      nombreCorto: ETIQUETA[c],
      nombreLargo: ETIQUETA[l],
      datosCorto: dc,
      datosLargo: dl,
    };
  }
  return null;
}

function shareVendedores(ventana) {
  if (!ventana) return null;
  const s = Number(ventana.sellers ?? 0);
  const b = Number(ventana.buyers ?? 0);
  if (s + b === 0) return null;
  return s / (s + b);
}
