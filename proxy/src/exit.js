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

export const UMBRALES = {
  // Tu salida como porcentaje de la reserva total del pool.
  salidaVsPool: { alarma: 0.10, atencion: 0.02 },
  // Porcentaje de vendedores únicos sobre el total de participantes únicos.
  vendedores: { alarma: 0.60, atencion: 0.55, saltoMinimo: 0.10 },
  // Liquidez retirada neta en 24 h, como porcentaje de la reserva de hoy.
  liquidezRetirada: { alarma: 0.25, atencion: 0.10 },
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
// propósito: dependen de la llave Analyst y todavía no se han visto correr
// contra eventos reales. Suben al frente cuando estén comprobados.
const PRIORIDAD = [
  "se_apago",
  "salida_vs_pool",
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

function usd(n) {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)} M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)} mil`;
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
          ? `Tu salida es ${pct(share)} del pool. Cabe.`
          : `Tu salida es ${pct(share)} de todo el pool.`,
      detalle: `Quieres sacar ${usd(posicionUsd)} de un pool que tiene ${usd(pool.reserveUsd)} en total.`,
      valor: share,
      umbral: u,
      datos: { posicionUsd, reservaUsd: pool.reserveUsd, share, dex: pool.dex },
      // El impacto estimado solo tiene sentido en producto constante.
      impactoEstimado: esProductoConstante ? share / (share + 0.5) : null,
      impactoNota: esProductoConstante
        ? "Estimación de producto constante, no una cotización. La cifra real sale de cotizar el swap."
        : `${pool.dex ?? "este DEX"} usa liquidez concentrada: la reserva total no dice la profundidad al precio de hoy. No estimamos impacto.`,
      fuente: FUENTE.poolsMulti(["reserve_in_usd"]),
    });
  } else if (pool.reserveUsd) {
    hallazgos.push({
      id: "tamano_pool",
      level: "info",
      titular: `El pool tiene ${usd(pool.reserveUsd)}.`,
      detalle: "Dinos cuánto quieres sacar y te decimos qué porcentaje del pool es.",
      valor: pool.reserveUsd,
      datos: { reservaUsd: pool.reserveUsd },
      fuente: FUENTE.poolsMulti(["reserve_in_usd"]),
    });
  }

  // ---- 2. Quién está vendiendo, y si eso cambió hace poco ----
  // Con pocos participantes el porcentaje no significa nada: un pool con
  // 1 comprador y 0 vendedores en 5 minutos daría "0% vendiendo", que suena
  // tranquilizador y no dice nada. Así que se exige muestra mínima y, si la
  // ventana corta es muy delgada, se usa una más larga.
  const edadHoras = pool.createdAt
    ? (ahora.getTime() - new Date(pool.createdAt).getTime()) / 3_600_000
    : null;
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
          ? `Este pool se apagó: ${apagon.operaciones24.toLocaleString("es-PE")} operaciones en 24 horas y ${apagon.operaciones6} en las últimas 6.`
          : `El movimiento está cayendo: ${apagon.operaciones6.toLocaleString("es-PE")} operaciones en 6 horas, contra las ${Math.round(apagon.esperadas6).toLocaleString("es-PE")} que marcaría el ritmo del día.`,
      detalle:
        apagon.nivel === "alarma"
          ? `Al ritmo del día habría unas ${Math.round(apagon.esperadas6).toLocaleString("es-PE")} en 6 horas. Hubo ${apagon.operaciones6}. El volumen de 24 horas que ves ya no dice nada de si puedes salir hoy.`
          : "Sigue operándose, pero más lento que hace unas horas. El volumen de 24 horas te va a sonar mejor de lo que está.",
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
          ? "Nadie operó este pool en 24 horas."
          : `Solo ${u24} billeteras operaron este pool en 24 horas.`,
      detalle:
        "Un pool que casi no se mueve es un pool del que cuesta salir: no hay quien te compre.",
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
        level === "info"
          ? `Vendedores y compradores parejos: ${pct(corto)} vendiendo.`
          : salto >= u.saltoMinimo
            ? `Los vendedores pasaron de ${pct(largo)} a ${pct(corto)} en los últimos minutos.`
            : `${pct(corto)} de los que se mueven están vendiendo.`,
      detalle: `En ${nombreCorto}: ${datosCorto.sellers} vendedores únicos contra ${datosCorto.buyers} compradores. En ${nombreLargo}: ${datosLargo.sellers} contra ${datosLargo.buyers}.`,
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
          ? `El pool nació hace ${Math.round(horas * 60)} minutos.`
          : horas < 48
            ? `El pool tiene ${Math.round(horas)} horas.`
            : `El pool tiene ${Math.round(horas / 24)} días.`,
      detalle:
        level === "atencion"
          ? "Un pool de menos de un día no tiene historia con la que compararlo."
          : "Hay historia suficiente para comparar.",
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
          ? `Los eventos de liquidez solo existen para PumpSwap y Meteora DAMM v2. Este pool está en ${pool.dex ?? "otro DEX"}, así que no podemos mostrar quién retiró ni cuándo.`
          : eventos.unavailable === "sin_llave"
            ? "Hace falta una llave de plan Analyst para leer los eventos de liquidez."
            : eventos.unavailable === "no_en_lote"
              ? "En la vigilancia de varios pools no se piden los eventos de liquidez: son una llamada por pool. Abre el pool y se miran."
              : "La llave fue rechazada al pedir los eventos de liquidez.",
    });
  } else if (eventos?.events?.length) {
    const desde = ahora.getTime() - 24 * 3_600_000;
    const recientes = eventos.events.filter((e) => new Date(e.at).getTime() >= desde);
    const retirado = recientes.filter((e) => e.kind === "remove").reduce((s, e) => s + (e.usd ?? 0), 0);
    const agregado = recientes.filter((e) => e.kind === "add").reduce((s, e) => s + (e.usd ?? 0), 0);
    const neto = retirado - agregado;

    if (neto > 0 && pool.reserveUsd) {
      const share = neto / pool.reserveUsd;
      const u = UMBRALES.liquidezRetirada;
      const level = share >= u.alarma ? "alarma" : share >= u.atencion ? "atencion" : "info";
      const mayor = recientes
        .filter((e) => e.kind === "remove")
        .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
      hallazgos.push({
        id: "liquidez_retirada",
        level,
        titular: `Se retiraron ${usd(neto)} netos de liquidez en 24 horas.`,
        detalle: mayor
          ? `El retiro más grande fue de ${usd(mayor.usd)}, hecho por ${mayor.from.slice(0, 4)}…${mayor.from.slice(-4)}.`
          : `Retirado ${usd(retirado)}, agregado ${usd(agregado)}.`,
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

    // El patrón clásico: quien puso la liquidez es quien la sacó.
    const quienAgrego = new Set(eventos.events.filter((e) => e.kind === "add").map((e) => e.from));
    const minimo = (pool.reserveUsd ?? 0) * UMBRALES.mismoQuePuso.minimoSobreReserva;
    const salida = eventos.events
      .filter(
        (e) =>
          e.kind === "remove" &&
          quienAgrego.has(e.from) &&
          (e.usd ?? 0) >= minimo &&
          minimo > 0,
      )
      .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
    if (salida) {
      hallazgos.push({
        id: "mismo_que_puso_retiro",
        level: "alarma",
        titular: "La misma billetera que puso la liquidez la retiró.",
        detalle: `${salida.from.slice(0, 4)}…${salida.from.slice(-4)} sacó ${usd(salida.usd)} el ${new Date(salida.at).toISOString().slice(0, 16).replace("T", " ")} UTC. Es ${pct((salida.usd ?? 0) / (pool.reserveUsd || 1))} de lo que el pool tiene hoy.`,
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
          ? "Hace falta una llave de plan Analyst para leer los mayores holders."
          : holders.unavailable === "no_en_lote"
            ? "En la vigilancia de varios pools no se pide la concentración: es una llamada por pool. Abre el pool y se mira."
            : "No hay datos de holders para este token.",
    });
  } else if (holders?.holders?.length) {
    const top10 = holders.holders
      .slice(0, 10)
      .reduce((s, h) => s + (Number(h.percentage ?? h.percentage_of_supply ?? 0) || 0), 0) / 100;
    if (top10 > 0) {
      const u = UMBRALES.concentracion;
      const level = top10 >= u.alarma ? "alarma" : top10 >= u.atencion ? "atencion" : "info";
      hallazgos.push({
        id: "concentracion",
        level,
        titular: `Las 10 billeteras más grandes tienen ${pct(top10)} del suministro.`,
        detalle:
          level === "info"
            ? "El suministro está repartido."
            : "Si una de ellas vende, sales detrás de ella.",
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
  const peor =
    hallazgos
      .filter((h) => h.level === nivel)
      .sort((a, b) => PRIORIDAD.indexOf(a.id) - PRIORIDAD.indexOf(b.id))[0] ?? null;

  return {
    pool: {
      address: pool.poolAddress,
      name: pool.name,
      dex: pool.dex,
      reserveUsd: pool.reserveUsd,
      baseToken: pool.baseToken,
    },
    nivel,
    titular: peor?.titular ?? "No hay datos suficientes para leer la salida.",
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

const ETIQUETA = { m5: "5 minutos", h1: "1 hora", h6: "6 horas", h24: "24 horas" };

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
