// El poller: toma fotos de lo que NO tiene historia.
//
// Por qué existe. La concentración en las 10 mayores billeteras y la presión de
// venta solo vienen con el valor de hoy: no hay endpoint que devuelva su
// historia. Si queremos poder decir "la concentración saltó" hay que haberla
// estado anotando. Lo que sí tiene historia (eventos de liquidez, número de
// holders) NO se fotografía: se lee cuando hace falta.
//
// Cada corrida agrega una línea JSON por pool. Formato JSONL a propósito:
// un juez puede abrir el archivo y ver los datos crudos sin instalar nada.

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as cg from "./cg.js";
import { top10De } from "./exit.js";
import { leerSemilla, RUTA_DATOS } from "./semilla.js";

const ARCHIVO = join(RUTA_DATOS, "fotos.jsonl");

export async function tomarFotos({ incluirHolders = cg.hasKey } = {}) {
  const semilla = await leerSemilla();
  if (!semilla.length) {
    throw new Error("No seed yet. Run this first: node src/semilla.js");
  }
  await mkdir(RUTA_DATOS, { recursive: true });

  // La semilla no es lo unico que hay que fotografiar: si alguien firmo una
  // watchlist con un pool que no esta en la semilla, ese pool es justo el que
  // le importa. Sin esto, la concentracion y la presion de venta de SUS pools
  // no tendrian historia con la que comparar.
  const vigilados = await poolsVigilados();
  const direcciones = [...new Set([...semilla.map((s) => s.poolAddress), ...vigilados])];

  const en = new Date().toISOString();
  let escritas = 0;
  let fallidas = 0;

  // Una sola llamada para todos los pools, no una por pool: la API pública
  // corta con 429 a la décima llamada seguida.
  const pools = await cg.poolsMulti("solana", direcciones);
  fallidas += direcciones.length - pools.length;

  for (const pool of pools) {
    try {
      const foto = fotoDe(pool, en);

      if (incluirHolders && pool.baseToken) {
        const h = await cg.mayoresBilleteras("solana", pool.baseToken, pool.poolAddress);
        const top10 = top10De(h);
        if (!h.unavailable && top10 !== null) {
          // Nombre nuevo a propósito. Las primeras fotos con llave anotaron
          // `top10Pct` contando al pool como una billetera: mezclarlas con
          // estas dibujaría una caída de la concentración que nunca ocurrió.
          foto.top10Billeteras = top10;
        } else if (h.unavailable) {
          foto.top10Falta = h.unavailable;
        }
      }

      await appendFile(ARCHIVO, JSON.stringify(foto) + "\n", "utf8");
      escritas++;
    } catch (err) {
      fallidas++;
      console.error(`[photo] ${pool.name ?? pool.poolAddress}: ${err.message}`);
    }
  }
  return { en, escritas, fallidas, archivo: ARCHIVO };
}

/**
 * Los pools que alguien firmo que vigila, de todas las billeteras.
 *
 * Se lee el archivo directo y no por watchlist.leer(), que es por billetera:
 * aqui no interesa de quien es cada pool, solo que haya que fotografiarlo. Si
 * el archivo no existe todavia, no hay vigilados y no es un error.
 */
async function poolsVigilados() {
  let texto;
  try {
    texto = await readFile(join(RUTA_DATOS, "watchlist.jsonl"), "utf8");
  } catch {
    return [];
  }
  const pools = new Set();
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      for (const p of JSON.parse(linea).pools ?? []) pools.add(p);
    } catch {
      // Una linea corrupta no debe tumbar la ronda de fotos.
    }
  }
  return [...pools];
}

/** Lee las fotos de un pool, de la más vieja a la más nueva. */
export async function fotosDe(poolAddress) {
  let texto;
  try {
    texto = await readFile(ARCHIVO, "utf8");
  } catch {
    return [];
  }
  const fotos = [];
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    try {
      const f = JSON.parse(linea);
      if (f.pool === poolAddress) fotos.push(f);
    } catch {
      // Una línea corrupta no debe tumbar la lectura entera.
    }
  }
  return fotos;
}

/**
 * La forma de una foto. Una sola definición, porque la usan dos sitios: el
 * poller cuando anota, y la ruta `/v1/exit` para armar el punto de AHORA. Sin
 * eso, la historia compararía contra la última foto y la frase sonaría a hoy
 * cuando el dato es de anteayer.
 *
 * Sin `top10Billeteras`: eso necesita otra llamada y una llave, y lo añade quien
 * fotografía, no quien lee.
 */
export function fotoDe(pool, en) {
  return {
    en,
    pool: pool.poolAddress,
    name: pool.name,
    dex: pool.dex,
    reserveUsd: pool.reserveUsd,
    priceUsd: pool.priceUsd,
    // Vendedores y compradores ÚNICOS, no número de operaciones.
    m5: compactar(pool.transactions?.m5),
    h1: compactar(pool.transactions?.h1),
    h6: compactar(pool.transactions?.h6),
    h24: compactar(pool.transactions?.h24),
    volH1: numero(pool.volumeUsd?.h1),
    volH24: numero(pool.volumeUsd?.h24),
  };
}

/**
 * Cuántos puntos se mandan al teléfono como máximo. Una pantalla no dibuja cien
 * puntos y la respuesta tiene que caber en una red de teléfono.
 */
export const MAXIMO_PUNTOS = 12;

/**
 * Reparte los puntos a lo largo de TODA la historia, en vez de quedarse con la
 * cola.
 *
 * Por qué importa, y por qué casi se me pasa: con el poller a 30 minutos —la
 * cadencia que recomienda el README— doce fotos son seis horas. Quedándose con
 * las últimas doce, el derrumbe de cuatro días que el proxy tiene anotado se
 * leería como "las últimas 6 horas" y casi todos los pools dirían "nada se
 * movió". Siempre entran la primera y la última: el cambio se mide contra la
 * foto más vieja que hay EN EL ARCHIVO, no contra la más vieja que se manda.
 *
 * Y reparte por TIEMPO, no por posición en la lista. Visto en el emulador: tres
 * fotos tomadas en cuarenta minutos y luego un salto de 67 horas daban tres
 * barras seguidas que decían "4 d" y se comían media pantalla para contar un
 * solo momento. El poller no corre a intervalos perfectos —se reinicia, se
 * despliega, se cae una ronda— así que la lista casi nunca está parejita.
 */
function repartir(fotos, maximo) {
  if (fotos.length <= 2) return fotos;
  const cuando = (f) => new Date(f.en).getTime();
  const inicio = cuando(fotos[0]);
  const fin = cuando(fotos[fotos.length - 1]);
  const tramo = fin - inicio;
  if (!(tramo > 0)) return fotos.slice(-maximo);
  // Separación mínima entre puntos. Dos fotos distintas tomadas con cuarenta
  // minutos de diferencia no son dos momentos de una historia de cuatro días:
  // son el mismo momento, y en pantalla salen como dos barras con la misma
  // etiqueta. La segunda no añade nada y le quita el sitio a una que sí.
  const separacion = tramo / (maximo * 2);
  const salida = [];
  for (let i = 0; i < maximo; i++) {
    const objetivo = inicio + (tramo * i) / (maximo - 1);
    let mejor = fotos[0];
    for (const f of fotos) {
      if (Math.abs(cuando(f) - objetivo) < Math.abs(cuando(mejor) - objetivo)) mejor = f;
    }
    const ultima = salida[salida.length - 1];
    if (!ultima || Math.abs(cuando(mejor) - cuando(ultima)) >= separacion) salida.push(mejor);
  }
  return salida;
}

/** Un punto de la serie, en números y con la edad en horas, no en fechas. */
function punto(foto, ahoraMs) {
  const h24 = foto.h24;
  const mueven = h24 ? Number(h24.b ?? 0) + Number(h24.s ?? 0) : 0;
  return {
    // Horas, no ISO: así el teléfono no necesita parsear fechas ni saber de
    // zonas horarias, y reusa la misma frase de duración que ya escribe.
    haceHoras: Math.max(0, (ahoraMs - Date.parse(foto.en)) / 3_600_000),
    reservaUsd: numero(foto.reserveUsd),
    precioUsd: numero(foto.priceUsd),
    volumen24: numero(foto.volH24),
    // Null, no 0: con nadie operando el porcentaje no significa nada, y un 0
    // se leería como "nadie vende", que es lo contrario de lo que pasa.
    shareVendedores24: mueven > 0 ? Number(h24.s ?? 0) / mueven : null,
    top10: foto.top10Billeteras === undefined ? null : numero(foto.top10Billeteras),
  };
}

/**
 * De cuánto a cuánto fue algo. `share` para lo que se mide en porcentaje de sí
 * mismo (una reserva que cae un 18 %); `salto` para lo que YA es un porcentaje
 * y se mueve en puntos (los vendedores, la concentración).
 *
 * Devuelve null en vez de NaN cuando falta una punta o el origen es cero: un
 * NaN se serializa a null sin avisar y la frase saldría con un hueco.
 */
function cambio(de, a, modo) {
  if (de === null || de === undefined || a === null || a === undefined) return null;
  if (modo === "share") return de === 0 ? null : { de, a, share: (a - de) / de };
  return { de, a, salto: a - de };
}

/**
 * La historia de un pool: la serie de fotos más el presente.
 *
 * Números, nunca frases: la app escribe la oración en el idioma del teléfono,
 * igual que con los hallazgos. Y si no hay fotos lo dice con un `razon`, en vez
 * de devolver una serie vacía que la pantalla tendría que adivinar.
 */
export function historiaDe(fotos, poolEnVivo, { ahora = new Date(), top10 = null, fotografiando = pollerEncendido() } = {}) {
  const ahoraMs = ahora.getTime();
  if (!fotos.length) {
    return {
      razon: fotografiando ? "sin_fotos" : "poller_apagado",
      cuantas: 0,
      puntos: [],
      cambios: {},
    };
  }

  const puntos = repartir(fotos, MAXIMO_PUNTOS).map((f) => punto(f, ahoraMs));
  // El punto de AHORA lleva el top 10 que la ruta ya pidió para el hallazgo de
  // concentración. Sin él, la única serie que de verdad no existe en ninguna
  // API —cómo se movió la concentración— se quedaría sin presente y sin delta,
  // que es justo para lo que se escribió el poller.
  const ahoraFoto = fotoDe(poolEnVivo, ahora.toISOString());
  if (top10 !== null) ahoraFoto.top10Billeteras = top10;
  puntos.push(punto(ahoraFoto, ahoraMs));

  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  const cambios = {};
  const QUE = [
    ["reservaUsd", "share"],
    ["precioUsd", "share"],
    ["volumen24", "share"],
    ["shareVendedores24", "salto"],
    ["top10", "salto"],
  ];
  for (const [clave, modo] of QUE) {
    const c = cambio(primero[clave], ultimo[clave], modo);
    if (c) cambios[clave] = c;
  }
  return {
    razon: null,
    cuantas: puntos.length,
    desdeHoras: primero.haceHoras,
    puntos,
    cambios,
  };
}

function compactar(v) {
  if (!v) return null;
  return { b: Number(v.buyers ?? 0), s: Number(v.sellers ?? 0), u: Number(v.unique_traders ?? 0) };
}

function numero(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Arranca el poller cada N minutos dentro del mismo proceso del servidor.
 *
 * Por qué en el proceso y no como tarea aparte: el valor de las fotos está en
 * que no se interrumpan, y un proceso que ya está despierto sirviendo la API es
 * lo más simple que no se olvida de correr. Con POLLER_MINUTOS en 0, apagado.
 */
/**
 * ¿Está el poller encendido? Lo pregunta la ruta para distinguir dos cosas que
 * se parecen y no son lo mismo: "este pool todavía no tiene fotos" (ponlo a
 * vigilar y las tendrá) de "aquí nadie está fotografiando nada" (no hay nada
 * que puedas hacer desde el teléfono). Decirle lo primero cuando pasa lo
 * segundo es mandarlo a firmar una watchlist para nada.
 */
export const pollerEncendido = () => Number(process.env.POLLER_MINUTOS || 0) > 0;

export function arrancarPoller() {
  const minutos = Number(process.env.POLLER_MINUTOS || 0);
  if (!Number.isFinite(minutos) || minutos <= 0) {
    console.log("[poller] off (POLLER_MINUTOS is not set)");
    return null;
  }
  const correr = async () => {
    try {
      const r = await tomarFotos();
      console.log(`[poller] ${r.escritas} photos, ${r.fallidas} failed`);
    } catch (err) {
      // Que falle una ronda no debe tumbar el servidor.
      console.error(`[poller] this round failed: ${err.message}`);
    }
  };
  correr();
  const temporizador = setInterval(correr, minutos * 60_000);
  // Sin unref, el temporizador impediría que el proceso termine solo.
  temporizador.unref?.();
  console.log(`[poller] every ${minutos} min`);
  return temporizador;
}

if (process.argv[1]?.endsWith("poller.js")) {
  const r = await tomarFotos();
  console.log(`photos: ${r.escritas} written, ${r.fallidas} failed → ${r.archivo}`);
}
