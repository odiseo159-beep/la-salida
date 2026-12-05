// Verificación de firmas ed25519 de Solana, sin dependencias.
//
// Node trae ed25519 en node:crypto, pero espera la llave pública en formato
// SPKI/DER y Solana la da como 32 bytes crudos en base58. El puente son los 12
// bytes de cabecera DER que identifican una llave Ed25519: se pegan delante de
// los 32 bytes y ya es una llave que node entiende.

import { createPublicKey, verify } from "node:crypto";

const ALFABETO = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Decodifica base58 (el de Bitcoin y Solana) a bytes. */
export function base58ADatos(texto) {
  if (typeof texto !== "string" || texto.length === 0) {
    throw new Error("base58 vacío");
  }
  const bytes = [0];
  for (const caracter of texto) {
    const valor = ALFABETO.indexOf(caracter);
    if (valor === -1) throw new Error(`carácter no válido en base58: ${caracter}`);
    let acarreo = valor;
    for (let i = 0; i < bytes.length; i++) {
      acarreo += bytes[i] * 58;
      bytes[i] = acarreo & 0xff;
      acarreo >>= 8;
    }
    while (acarreo > 0) {
      bytes.push(acarreo & 0xff);
      acarreo >>= 8;
    }
  }
  // Cada '1' inicial en base58 es un byte cero.
  let ceros = 0;
  while (ceros < texto.length && texto[ceros] === "1") ceros++;
  return Buffer.from([...new Array(ceros).fill(0), ...bytes.reverse()]);
}

// Cabecera DER de una llave pública Ed25519 (RFC 8410).
const CABECERA_DER = Buffer.from([
  0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
]);

function llavePublicaDesdeBase58(direccion) {
  const crudos = base58ADatos(direccion);
  if (crudos.length !== 32) {
    throw new Error(`una llave pública de Solana tiene 32 bytes, no ${crudos.length}`);
  }
  return createPublicKey({
    key: Buffer.concat([CABECERA_DER, crudos]),
    format: "der",
    type: "spki",
  });
}

/**
 * ¿Firmó esa billetera ese mensaje?
 * Devuelve true o false; nunca lanza por una firma mal formada, porque una
 * firma basura es un "no" y no un error del servidor.
 */
export function firmaValida({ direccion, mensaje, firmaBase58 }) {
  try {
    const llave = llavePublicaDesdeBase58(direccion);
    const firma = base58ADatos(firmaBase58);
    if (firma.length !== 64) return false;
    return verify(null, Buffer.from(mensaje, "utf8"), llave, firma);
  } catch {
    return false;
  }
}

/**
 * El mensaje que se firma, armado igual en el servidor y en la app.
 *
 * Va en texto legible porque la billetera se lo muestra a la persona antes de
 * firmar: quien firma tiene que poder leer a qué se está comprometiendo. Y
 * lleva la fecha para que una firma vieja no se pueda reusar.
 */
export function mensajeDeWatchlist({ direccion, pools, fecha }) {
  return [
    "La Salida",
    "Vigilar estos pools:",
    ...[...pools].sort(),
    `Billetera: ${direccion}`,
    `Fecha: ${fecha}`,
  ].join("\n");
}

/** Ventana en la que una firma se acepta, en minutos. */
export const VENTANA_MINUTOS = 10;

export function fechaDentroDeVentana(fecha, ahora = Date.now()) {
  const t = new Date(fecha).getTime();
  if (!Number.isFinite(t)) return false;
  return Math.abs(ahora - t) <= VENTANA_MINUTOS * 60_000;
}
