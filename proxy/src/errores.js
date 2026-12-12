/**
 * Los ids de error que esta API puede devolver.
 *
 * Por qué existe la lista, y por qué en su propio archivo. La prosa de `error`
 * está en inglés y es para quien mire la respuesta con curl; la app no la
 * enseña ni aunque esté en inglés, porque la app también habla castellano y el
 * servidor no sabe en qué idioma está el teléfono. La app lee `codigo` y
 * escribe la frase ella, en Textos.kt. Es el mismo trato que los hallazgos: el
 * servidor manda ids, la app escribe el texto.
 *
 * Vive aparte de server.js para que una herramienta pueda leer el contrato sin
 * levantar un servidor: importar server.js abre el puerto 8787.
 *
 * `tools/verificar-errores.mjs` compara esta lista contra lo que Textos.kt sabe
 * decir, en las dos direcciones.
 */
export const ERRORES = new Set([
  "red_no_soportada",
  "pool_invalido",
  "token_invalido",
  "direccion_invalida",
  "tamano_invalido",
  "pools_vacio",
  "demasiados_pools",
  "fuente_invalida",
  "cuerpo_ilegible",
  "firma_vencida",
  "firma_invalida",
  "pool_no_encontrado",
  "token_sin_pools",
  "ruta_no_servida",
  "demasiadas_peticiones",
  "fuente_fallo",
]);

/** El id, o revienta: un error sin id declarado es un error de programación. */
export const codigoDeError = (codigo) => {
  if (!ERRORES.has(codigo)) throw new Error(`Error with no declared id: ${codigo}`);
  return codigo;
};
