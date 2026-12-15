// Lo que la billetera tiene en mainnet y es propio de Seeker: SKR y el Seeker
// Genesis Token.
//
// La app firma en devnet, pero la llave pública es la misma en cualquier red:
// por eso el saldo de SKR y el Genesis Token se leen en mainnet, que es donde
// existen. Sin dependencias: dos llamadas RPC con fetch, igual que el resto
// del proxy.
//
// Docs de Solana Mobile:
//   SKR  https://docs.solanamobile.com/solana-mobile-stack/skr
//   SGT  https://docs.solanamobile.com/solana-mobile-stack/seeker-genesis-token

export const RPC_MAINNET = process.env.SOLANA_RPC_MAINNET || "https://api.mainnet-beta.solana.com";

/** SKR, el token del ecosistema Solana Mobile. SPL Token clásico. */
export const SKR_MINT = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
/** El grupo de Token-2022 al que pertenece todo Seeker Genesis Token. */
export const SGT_GRUPO = "GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

// Lo que se lee de una billetera cambia poco: cinco minutos de caché evitan
// gastar el límite del RPC público cada vez que alguien abre la app.
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();

async function rpc(metodo, params) {
  const r = await fetch(RPC_MAINNET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: metodo, params }),
    signal: AbortSignal.timeout(12_000),
  });
  const json = await r.json().catch(() => null);
  if (!r.ok || !json || json.error) {
    throw new Error(`mainnet RPC ${metodo}: ${json?.error?.message ?? `HTTP ${r.status}`}`);
  }
  return json.result;
}

/** Cuántos SKR tiene la billetera, sumando todas sus cuentas de SKR. */
export async function saldoSkr(direccion) {
  const r = await rpc("getTokenAccountsByOwner", [direccion, { mint: SKR_MINT }, { encoding: "jsonParsed" }]);
  return (r?.value ?? []).reduce(
    (suma, c) => suma + Number(c.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0),
    0,
  );
}

/**
 * ¿Esta mint es un Seeker Genesis Token? Lo es si su extensión
 * `tokenGroupMember` apunta al grupo de los SGT. Es la misma prueba que hace el
 * paquete oficial (`@solana-mobile/skr-genesis-token`): pertenencia al grupo.
 * Entrar a un grupo de Token-2022 exige la firma de quien administra el grupo,
 * así que una mint cualquiera no puede declararse miembro.
 */
export function esGenesis(mintParseada) {
  const info = mintParseada?.data?.parsed?.info;
  if (mintParseada?.owner !== TOKEN_2022 || !info) return false;
  const miembro = (info.extensions ?? []).find((e) => e.extension === "tokenGroupMember");
  return miembro?.state?.group === SGT_GRUPO;
}

/** La mint del Seeker Genesis Token que tiene la billetera, o null. */
export async function genesisDe(direccion) {
  const r = await rpc("getTokenAccountsByOwner", [direccion, { programId: TOKEN_2022 }, { encoding: "jsonParsed" }]);
  // Un SGT es un NFT: decimales 0 y saldo 1. Una cuenta vacía puede quedar
  // después de pasarlo a otra cuenta propia, y esa no cuenta.
  const candidatas = (r?.value ?? [])
    .map((c) => c.account?.data?.parsed?.info)
    .filter((i) => i?.tokenAmount?.decimals === 0 && i?.tokenAmount?.amount === "1")
    .map((i) => i.mint)
    .slice(0, 100);
  if (!candidatas.length) return null;
  const mints = await rpc("getMultipleAccounts", [candidatas, { encoding: "jsonParsed" }]);
  const i = (mints?.value ?? []).findIndex(esGenesis);
  return i === -1 ? null : candidatas[i];
}

/**
 * SKR y Genesis Token de una billetera. Nunca tira: si mainnet no contesta, lo
 * dice con un `razon` y la app sigue. Lo que la persona vino a ver es la
 * salida, no esto.
 */
export async function leerBilletera(direccion) {
  const guardado = cache.get(direccion);
  if (guardado && Date.now() - guardado.t < CACHE_MS) return guardado.v;
  const [skr, sgt] = await Promise.allSettled([saldoSkr(direccion), genesisDe(direccion)]);
  const v = {
    red: "solana:mainnet",
    skr: skr.status === "fulfilled" ? { saldo: skr.value } : { saldo: null, razon: "mainnet_no_responde" },
    genesis: sgt.status === "fulfilled"
      ? { tiene: sgt.value !== null, mint: sgt.value }
      : { tiene: null, mint: null, razon: "mainnet_no_responde" },
    fuente: {
      rpc: "getTokenAccountsByOwner + getMultipleAccounts",
      skrMint: SKR_MINT,
      grupoGenesis: SGT_GRUPO,
    },
  };
  for (const r of [skr, sgt]) if (r.status === "rejected") console.error(`[seeker] ${direccion}: ${r.reason?.message}`);
  // Un fallo no se guarda en caché: la próxima vez se vuelve a intentar.
  if (skr.status === "fulfilled" && sgt.status === "fulfilled") cache.set(direccion, { t: Date.now(), v });
  return v;
}
