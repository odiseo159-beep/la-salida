// Prueba la verificación de firmas con llaves de verdad, sin red.
//
// Genera un par ed25519, firma el mensaje de la watchlist y comprueba que el
// servidor lo acepta. Después lo altera de cinco maneras distintas y comprueba
// que lo rechaza: una verificación que solo se ha visto decir "sí" no sirve.
//
//   node tools/verificar-firma.mjs

import { generateKeyPairSync, sign } from "node:crypto";
import {
  base58ADatos,
  fechaDentroDeVentana,
  firmaDelPayload,
  firmaValida,
  mensajeDeWatchlist,
} from "../src/firma.js";

const ALFABETO = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function datosABase58(buf) {
  let numero = 0n;
  for (const b of buf) numero = numero * 256n + BigInt(b);
  let salida = "";
  while (numero > 0n) {
    salida = ALFABETO[Number(numero % 58n)] + salida;
    numero /= 58n;
  }
  for (const b of buf) {
    if (b === 0) salida = "1" + salida;
    else break;
  }
  return salida || "1";
}

function parDeLlaves() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  // Los últimos 32 bytes del SPKI son la llave pública cruda.
  const spki = publicKey.export({ format: "der", type: "spki" });
  return { direccion: datosABase58(spki.subarray(spki.length - 32)), privateKey };
}

let fallos = 0;
const comprobar = (nombre, condicion) => {
  console.log(`${condicion ? "ok  " : "FAIL"}  ${nombre}`);
  if (!condicion) fallos++;
};

// --- base58 ida y vuelta, incluidos los ceros de cabecera ---
for (const original of [
  Buffer.from([0, 0, 1, 2, 3]),
  Buffer.alloc(32, 7),
  Buffer.from([255, 254, 253]),
]) {
  const vuelta = base58ADatos(datosABase58(original));
  comprobar(
    `base58 round trip (${original.length} bytes, ${original[0]} first)`,
    Buffer.compare(original, vuelta) === 0,
  );
}

// --- el camino bueno ---
const { direccion, privateKey } = parDeLlaves();
const pools = ["Pool2222222222222222222222222222", "Pool1111111111111111111111111111"];
const fecha = new Date().toISOString();
const mensaje = mensajeDeWatchlist({ direccion, pools, fecha });
const firmaBase58 = datosABase58(sign(null, Buffer.from(mensaje, "utf8"), privateKey));

comprobar("accepts the correct signature", firmaValida({ direccion, mensaje, firmaBase58 }));
comprobar("the current timestamp is inside the window", fechaDentroDeVentana(fecha));

// --- el mensaje se arma igual sin importar el orden de los pools ---
comprobar(
  "the pool order does not change the message",
  mensajeDeWatchlist({ direccion, pools: [...pools].reverse(), fecha }) === mensaje,
);

// --- los rechazos ---
comprobar(
  "rejects an altered message",
  !firmaValida({ direccion, mensaje: mensaje + " ", firmaBase58 }),
);
comprobar(
  "rejects another wallet",
  !firmaValida({ direccion: parDeLlaves().direccion, mensaje, firmaBase58 }),
);
comprobar(
  "rejects a signature from another key",
  !firmaValida({
    direccion,
    mensaje,
    firmaBase58: datosABase58(sign(null, Buffer.from(mensaje, "utf8"), parDeLlaves().privateKey)),
  }),
);
comprobar("rejects garbage as a signature", !firmaValida({ direccion, mensaje, firmaBase58: "nopes" }));
comprobar(
  "rejects an address that is not 32 bytes",
  !firmaValida({ direccion: "abc", mensaje, firmaBase58 }),
);
comprobar(
  "rejects a stale timestamp",
  !fechaDentroDeVentana(new Date(Date.now() - 60 * 60_000).toISOString()),
);
comprobar(
  "rejects a future timestamp",
  !fechaDentroDeVentana(new Date(Date.now() + 60 * 60_000).toISOString()),
);

// --- lo que devuelve de verdad Mobile Wallet Adapter ---
//
// `sign_messages` no devuelve la firma sola: devuelve el mensaje con la firma
// pegada al final. Si el servidor solo aceptara 64 bytes, cada POST de la app
// daría 400. Esto comprueba que acepta el payload entero y que no acepta una
// firma pegada a OTRO texto.
const firmaCruda = sign(null, Buffer.from(mensaje, "utf8"), privateKey);
const payloadMwa = Buffer.concat([Buffer.from(mensaje, "utf8"), firmaCruda]);

comprobar(
  "accepts the MWA payload (message || signature)",
  firmaValida({ direccion, mensaje, firmaBase58: datosABase58(payloadMwa) }),
);
comprobar(
  "the signature cut from the payload is the last 64 bytes",
  Buffer.compare(firmaDelPayload(payloadMwa, mensaje), firmaCruda) === 0,
);
comprobar(
  "rejects a payload with another prefix",
  !firmaValida({
    direccion,
    mensaje,
    firmaBase58: datosABase58(
      Buffer.concat([
        Buffer.from("otro texto que no es el mensaje".padEnd(mensaje.length, "."), "utf8"),
        firmaCruda,
      ]),
    ),
  }),
);
comprobar(
  "rejects a payload of odd length",
  !firmaValida({
    direccion,
    mensaje,
    firmaBase58: datosABase58(Buffer.concat([payloadMwa, Buffer.from([0])])),
  }),
);

console.log();
if (fallos) {
  console.error(`${fallos} check(s) failed.`);
  process.exit(1);
}
console.log("Signature verification accepts the good and rejects the bad.");
