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
  console.log(`${condicion ? "ok   " : "FALLA"}  ${nombre}${detalle ? ` — ${detalle}` : ""}`);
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
  if (!res.ok) throw new Error(`${ruta} devolvió ${res.status}`);
  return res.json();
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
    comprobar(`/health tiene ${campo}`, tiene(salud, campo));
  }
  comprobar(
    "la atribución nombra a quien da los datos",
    /coingecko|geckoterminal/i.test(salud.atribucion?.texto ?? ""),
    salud.atribucion?.texto,
  );
  comprobar(
    "el enlace de atribución es de ellos",
    /^https:\/\/(www\.)?(coingecko|geckoterminal)\.com/.test(salud.atribucion?.enlace ?? ""),
    salud.atribucion?.enlace,
  );

  // ---- /v1/lista ----
  const lista = await pedir("/v1/lista?network=solana&fuente=trending&size=2000");
  for (const campo of CAMPOS.lista) {
    comprobar(`/v1/lista tiene ${campo}`, tiene(lista, campo));
  }
  comprobar("/v1/lista trae pools", (lista.pools ?? []).length > 0, `${lista.pools?.length} pools`);
  const primero = lista.pools?.[0];
  for (const campo of CAMPOS.poolDeLista) {
    comprobar(`cada pool de la lista tiene ${campo}`, tiene(primero, campo));
  }
  comprobar(
    "el nivel es uno de los tres que la app conoce",
    lista.pools.every((p) => ["info", "atencion", "alarma"].includes(p.nivel)),
  );
  // Si todo sale en el mismo nivel, la lista no sirve para decidir nada.
  const niveles = new Set(lista.pools.map((p) => p.nivel));
  comprobar(
    "la lista discrimina (no todo en el mismo nivel)",
    niveles.size > 1,
    [...niveles].join(", "),
  );

  // ---- /v1/vigilancia: la misma forma, porque la app usa el mismo parseo ----
  const direcciones = lista.pools.slice(0, 3).map((p) => p.pool.address);
  const vig = await pedir(
    `/v1/vigilancia?network=solana&pools=${direcciones.join(",")}&size=2000`,
  );
  comprobar("/v1/vigilancia devuelve los pools pedidos", vig.pools?.length === direcciones.length);
  for (const campo of CAMPOS.poolDeLista) {
    comprobar(`cada pool vigilado tiene ${campo}`, tiene(vig.pools?.[0], campo));
  }
  comprobar(
    "la vigilancia dice qué no miró, en vez de callarlo",
    (vig.pools?.[0]?.faltantes ?? []).some((f) => f.razon === "no_en_lote"),
  );

  // ---- /v1/exit: la lectura completa de un pool ----
  const lectura = await pedir(
    `/v1/exit?network=solana&pool=${direcciones[0]}&size=2000`,
  );
  for (const campo of CAMPOS.lectura) {
    comprobar(`/v1/exit tiene ${campo}`, tiene(lectura, campo));
  }
  const h = lectura.hallazgos?.[0];
  for (const campo of CAMPOS.hallazgo) {
    comprobar(`cada hallazgo tiene ${campo}`, tiene(h, campo));
  }
  comprobar(
    "la fuente es estructurada y no una frase",
    typeof h?.fuente === "object" && Array.isArray(h?.fuente?.campos),
  );
  comprobar(
    "la fuente nombra un endpoint de la documentación",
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
    "ninguna fuente trae prosa en castellano",
    !fuentes.some((f) => /[áéíóúñ]| del | de la | sin /i.test(f)),
    fuentes.find((f) => /[áéíóúñ]| del | de la | sin /i.test(f)) ?? "",
  );
} catch (err) {
  console.error(`\nNo se pudo terminar: ${err.message}`);
  console.error(`¿Está corriendo el proxy en ${BASE}?`);
  process.exit(1);
}

console.log();
if (fallos) {
  console.error(`${fallos} comprobación(es) falló(aron).`);
  process.exit(1);
}
console.log("El proxy devuelve lo que la app lee.");
