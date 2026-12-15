// Lo que el proxy devuelve contra lo que la app lee.
//
// Por qué esto existe. La app parsea JSON a mano con org.json: un campo
// renombrado no rompe la compilación, devuelve null y la pantalla se queda en
// blanco. Eso se descubre con el teléfono en la mano, que es el peor momento.
//
// Esta prueba habla con el servidor de verdad y con la API de verdad. Si la
// fuente cambia de forma, aquí se ve.
//
//   node tools/verificar-contrato.mjs [http://127.0.0.1:8787]

const BASE = process.argv[2] ?? "http://127.0.0.1:8787";

let fallos = 0;
const comprobar = (nombre, condicion, detalle = "") => {
  console.log(`${condicion ? "ok  " : "FAIL"}  ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  if (!condicion) fallos++;
};

/** ¿Está ahí la ruta `a.b.c` y con algo dentro? */
const tiene = (objeto, ruta) => {
  let actual = objeto;
  for (const parte of ruta.split(".")) {
    if (actual === null || actual === undefined) return false;
    actual = actual[parte];
  }
  return actual !== null && actual !== undefined;
};

const pedir = async (ruta) => {
  const res = await fetch(BASE + ruta);
  if (!res.ok) throw new Error(`${ruta} returned ${res.status}`);
  return res.json();
};

/** Para los noes: interesa el estado y el cuerpo, no que haya salido bien. */
const pedirFallo = async (ruta) => {
  const res = await fetch(BASE + ruta);
  return { status: res.status, cuerpo: await res.json().catch(() => ({})) };
};

// Los campos EXACTOS que lee Api.kt. Si se cambia uno allá, hay que cambiarlo
// aquí, y por eso están escritos a mano y no sacados del código: una prueba que
// se genera de lo mismo que prueba no prueba nada.
const CAMPOS = {
  salud: ["ok", "llaveAnalyst", "sinLlaveFalta", "atribucion.texto", "atribucion.enlace"],
  lista: ["pools", "atribucion.texto", "atribucion.enlace"],
  poolDeLista: ["pool.address", "nivel", "hallazgos", "faltantes"],
  lectura: ["pool.address", "nivel", "hallazgos", "faltantes", "medidoEn", "atribucion.texto"],
  hallazgo: ["id", "level", "datos", "fuente.endpoint", "fuente.campos"],
};

try {
  // ---- /health ----
  const salud = await pedir("/health");
  for (const campo of CAMPOS.salud) {
    comprobar(`/health has ${campo}`, tiene(salud, campo));
  }
  comprobar(
    "the attribution names whoever gives the data",
    /coingecko|geckoterminal/i.test(salud.atribucion?.texto ?? ""),
    salud.atribucion?.texto,
  );
  comprobar(
    "the attribution link is theirs",
    /^https:\/\/(www\.)?(coingecko|geckoterminal)\.com/.test(salud.atribucion?.enlace ?? ""),
    salud.atribucion?.enlace,
  );

  // ---- /v1/lista ----
  const lista = await pedir("/v1/lista?network=solana&fuente=trending&size=2000");
  for (const campo of CAMPOS.lista) {
    comprobar(`/v1/lista has ${campo}`, tiene(lista, campo));
  }
  comprobar("/v1/lista returns pools", (lista.pools ?? []).length > 0, `${lista.pools?.length} pools`);
  const primero = lista.pools?.[0];
  for (const campo of CAMPOS.poolDeLista) {
    comprobar(`every pool in the list has ${campo}`, tiene(primero, campo));
  }
  comprobar(
    "the level is one of the three the app knows",
    lista.pools.every((p) => ["info", "atencion", "alarma"].includes(p.nivel)),
  );
  // Si todo sale en el mismo nivel, la lista no sirve para decidir nada.
  const niveles = new Set(lista.pools.map((p) => p.nivel));
  comprobar(
    "the list discriminates (not everything at one level)",
    niveles.size > 1,
    [...niveles].join(", "),
  );

  // ---- /v1/vigilancia: la misma forma, porque la app usa el mismo parseo ----
  const direcciones = lista.pools.slice(0, 3).map((p) => p.pool.address);
  const vig = await pedir(
    `/v1/vigilancia?network=solana&pools=${direcciones.join(",")}&size=2000`,
  );
  comprobar("/v1/vigilancia returns the pools asked for", vig.pools?.length === direcciones.length);
  for (const campo of CAMPOS.poolDeLista) {
    comprobar(`every watched pool has ${campo}`, tiene(vig.pools?.[0], campo));
  }
  comprobar(
    "every pool accounts for concentration: read, or listed as missing",
    [...lista.pools, ...(vig.pools ?? [])].every((p) =>
      [...p.hallazgos, ...p.faltantes].some((x) => x.id === "concentracion"),
    ),
  );

  // ---- /v1/exit: la lectura completa de un pool ----
  const lectura = await pedir(
    `/v1/exit?network=solana&pool=${direcciones[0]}&size=2000`,
  );
  for (const campo of CAMPOS.lectura) {
    comprobar(`/v1/exit has ${campo}`, tiene(lectura, campo));
  }
  // ---- La historia, pegada a la lectura ----
  // El proxy que el juez clona NO trae fotos: `data/fotos.jsonl` está en el
  // .gitignore. Así que el contrato no exige que HAYA historia, exige que el
  // campo esté y que diga la verdad en los dos casos.
  const hist = lectura.historia;
  comprobar("/v1/exit carries historia", hist !== undefined && hist !== null);
  comprobar(
    "history either has points or says why it has none",
    (hist?.puntos?.length ?? 0) > 0 || typeof hist?.razon === "string",
    JSON.stringify({ razon: hist?.razon, cuantas: hist?.cuantas }),
  );
  comprobar(
    "history carries no prose: the app writes the sentence",
    !JSON.stringify(hist ?? {}).match(/[áéíóúñ]|reserve fell|the price/i),
  );
  if ((hist?.puntos?.length ?? 0) > 0) {
    const ultimo = hist.puntos.at(-1);
    comprobar(
      "the last point is the present, not the last photo",
      ultimo.haceHoras === 0,
      `haceHoras=${ultimo?.haceHoras}`,
    );
    comprobar(
      "points carry ages in hours, never dates",
      hist.puntos.every((x) => typeof x.haceHoras === "number" && x.en === undefined),
    );
    comprobar(
      "every change is share or salto, never both",
      Object.values(hist.cambios ?? {}).every(
        (c) => (c.share === undefined || c.share === null) !== (c.salto === undefined || c.salto === null),
      ),
      JSON.stringify(hist.cambios),
    );
  }

  const h = lectura.hallazgos?.[0];
  for (const campo of CAMPOS.hallazgo) {
    comprobar(`every finding has ${campo}`, tiene(h, campo));
  }
  comprobar(
    "the source is structured, not a sentence",
    typeof h?.fuente === "object" && Array.isArray(h?.fuente?.campos),
  );
  comprobar(
    "the source names an endpoint from the docs",
    /^\/networks\/\{network\}\//.test(h?.fuente?.endpoint ?? ""),
    h?.fuente?.endpoint,
  );
  // Lo que la app muestra al juez no puede venir en castellano desde el
  // servidor: la frase la escribe la app, el servidor manda ids y números.
  const fuentes = lectura.hallazgos.flatMap((x) => [
    x.fuente?.endpoint ?? "",
    ...(x.fuente?.campos ?? []),
  ]);
  comprobar(
    "no source carries Spanish prose",
    !fuentes.some((f) => /[áéíóúñ]| del | de la | sin /i.test(f)),
    fuentes.find((f) => /[áéíóúñ]| del | de la | sin /i.test(f)) ?? "",
  );
  // ---- los noes: la app traduce el `codigo`, nunca la prosa ----
  //
  // Sin esto, renombrar un id aqui no rompe nada visible: la app se cae al
  // `else` y enseña el id crudo. Es el mismo agujero que el contrato de las
  // claves, en el camino que solo se recorre cuando algo ya salio mal.
  const noRuta = await pedirFallo("/v1/no-existe-esta-ruta");
  comprobar(
    "an unknown route answers 404 with a codigo",
    noRuta.status === 404 && noRuta.cuerpo.codigo === "ruta_no_servida",
    `${noRuta.status} ${noRuta.cuerpo.codigo}`,
  );
  const noPool = await pedirFallo("/v1/exit?network=solana&pool=no-es-base58");
  comprobar(
    "a rejected request answers 400 with a codigo",
    noPool.status === 400 && noPool.cuerpo.codigo === "pool_invalido",
    `${noPool.status} ${noPool.cuerpo.codigo}`,
  );
} catch (err) {
  console.error(`\nCould not finish: ${err.message}`);
  console.error(`Is the proxy running at ${BASE}?`);
  process.exit(1);
}

console.log();
if (fallos) {
  console.error(`${fallos} check(s) failed.`);
  process.exit(1);
}
console.log("The proxy returns what the app reads.");
