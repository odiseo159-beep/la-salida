// Prueba la verificación de Seeker sin red: el Genesis Token por pertenencia al
// grupo, y la regla de que una misma mint no verifica dos billeteras.
//
// Firma watchlists con llaves de verdad y le pasa al guardado una búsqueda del
// Genesis Token falsa, para cubrir los cuatro casos sin depender de mainnet.
//
//   node tools/verificar-seeker.mjs

import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Un directorio de datos propio: la prueba no toca la watchlist de verdad.
const DIR = mkdtempSync(join(tmpdir(), "kywo-seeker-"));
process.env.DATOS_DIR = DIR;
const { esGenesis, SGT_GRUPO } = await import("../src/seeker.js");
const { guardar, leer, mensajeDeWatchlist } = await import("../src/watchlist.js");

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
function firmada(pools) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const direccion = datosABase58(spki.subarray(spki.length - 32));
  const fecha = new Date().toISOString();
  const mensaje = mensajeDeWatchlist({ direccion, pools, fecha });
  return { direccion, pools, fecha, firma: datosABase58(sign(null, Buffer.from(mensaje, "utf8"), privateKey)) };
}

let fallos = 0;
const comprobar = (nombre, condicion) => {
  console.log(`${condicion ? "ok  " : "FAIL"}  ${nombre}`);
  if (!condicion) fallos++;
};

// --- el Genesis Token, por la cuenta de la mint tal como la da jsonParsed ---
// Recortada del SGT de ejemplo de la documentación de Solana Mobile
// (5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj), leído en mainnet.
const mintSgt = (grupo, owner = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb") => ({
  owner,
  data: { parsed: { type: "mint", info: { decimals: 0, supply: "1", extensions: [
    { extension: "metadataPointer", state: { metadataAddress: SGT_GRUPO } },
    { extension: "tokenGroupMember", state: { group: grupo, memberNumber: 20, mint: "5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj" } },
  ] } } },
});
comprobar("a mint in the Genesis group is a Genesis Token", esGenesis(mintSgt(SGT_GRUPO)));
comprobar("a mint in another group is not", !esGenesis(mintSgt("11111111111111111111111111111111")));
comprobar("a Genesis-looking mint outside Token-2022 is not", !esGenesis(mintSgt(SGT_GRUPO, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")));
comprobar("an account with no extensions is not", !esGenesis({ owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", data: { parsed: { info: {} } } }));

// --- la watchlist firmada, con los cuatro casos de Seeker ---
const pools = ["BX46tros75c1U3yJTWMbiMA5PhxmC2W9wwycCPaJ89oR"];
const MINT = "BvaLsqrhyfrL89p4JmYUh9utnXLLY8PrnMafLCgkczYZ";

const a = firmada(pools);
const ra = await guardar(a, { buscarGenesis: async () => MINT });
comprobar("a signed wallet holding a Genesis Token is verified", ra.ok && ra.seeker?.verificado === true && ra.seeker.mint === MINT);
comprobar("reading it back says it is verified", (await leer(a.direccion))?.seekerVerificado === true);

const ra2 = await guardar(firmada(pools), { buscarGenesis: async () => MINT });
comprobar("the same Genesis mint does not verify a second wallet", ra2.ok && ra2.seeker?.verificado === false && ra2.seeker.razon === "genesis_ya_usado");

const a2 = { ...firmada(pools) };
const mismo = await guardar({ ...a, fecha: new Date().toISOString(), firma: firmada(pools).firma }, { buscarGenesis: async () => MINT });
comprobar("a bad signature is still rejected before any Seeker check", !mismo.ok && mismo.codigo === "firma_invalida");

const rb = await guardar(a2, { buscarGenesis: async () => null });
comprobar("a wallet without a Genesis Token is saved, not verified", rb.ok && rb.seeker?.verificado === false && rb.seeker.razon === "sin_genesis");
comprobar("and reading it back says not verified", (await leer(a2.direccion))?.seekerVerificado === false);

const rc = await guardar(firmada(pools), { buscarGenesis: async () => { throw new Error("429"); } });
comprobar("if mainnet fails, the watchlist is still saved", rc.ok && rc.seeker?.razon === "mainnet_no_responde");

rmSync(DIR, { recursive: true, force: true });
console.log(fallos ? `\n${fallos} failed` : "\nall passed");
process.exit(fallos ? 1 : 0);
