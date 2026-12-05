// Verificación de firmas ed25519 de Solana, sin dependencias.
//
// Node trae ed25519 en node:crypto, pero espera la llave pública en formato
// SPKI/DER y Solana la da como 32 bytes crudos en base58. El puente son los 12
// bytes de cabecera DER que identifican una llave Ed25519: se pegan delante de
// los 32 bytes y ya es una llave que node entiende.

import { createPublicKey, verify } from "node:crypto";

const ALFABETO = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Largo de una firma ed25519, en bytes. */
export const LARGO_FIRMA = 64;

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
 * Saca la firma de lo que devuelve la billetera.
 *
 * Mobile Wallet Adapter no devuelve la firma sola. Su método `sign_messages`
 * devuelve `signed_payloads`, y cada uno es el MENSAJE con las firmas pegadas
 * al final:
 *
 *     mensaje || firma1 || firma2 || ...
 *
 * (Se puede leer en la librería: el camino `signMessagesDetached` reconstruye
 * las partes restando 64 * nDirecciones al largo del payload y cortando cada
 * firma con copyOfRange desde ahí. Ver mobile-wallet-adapter-clientlib 2.1.1,
 * MobileWalletAdapterClient$SignMessagesFuture.)
 *
 * La app recorta los últimos 64 bytes antes de mandar. Pero si llega el payload
 * entero igual se acepta, con una condición: el prefijo tiene que ser
 * exactamente el mensaje que esperábamos. Así una firma que viene pegada a otro
 * texto no entra por esta puerta.
 *
 * Devuelve el Buffer de 64 bytes, o null si no hay forma de leerlo.
 */
export function firmaDelPayload(datos, mensaje) {
  if (datos.length === LARGO_FIRMA) return datos;
  const esperado = Buffer.from(mensaje, "utf8");
  if (datos.length !== esperado.length + LARGO_FIRMA) return null;
  if (!datos.subarray(0, esperado.length).equals(esperado)) return null;
  return datos.subarray(esperado.length);
}

/**
 * ¿Firmó esa billetera ese mensaje?
 * Devuelve true o false; nunca lanza por una firma mal formada, porque una
 * firma basura es un "no" y no un error del servidor.
 */
export function firmaValida({ direccion, mensaje, firmaBase58 }) {
  try {
    const llave = llavePublicaDesdeBase58(direccion);
    const firma = firmaDelPayload(base58ADatos(firmaBase58), mensaje);
    if (firma === null) return false;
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
