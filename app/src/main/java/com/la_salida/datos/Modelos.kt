package com.la_salida.datos

/** Qué tan grave es un hallazgo. El orden importa: INFO < ATENCION < ALARMA. */
enum class Nivel { INFO, ATENCION, ALARMA;
    companion object {
        fun de(valor: String?): Nivel = when (valor) {
            "alarma" -> ALARMA
            "atencion" -> ATENCION
            else -> INFO
        }
    }
}

/**
 * Un hallazgo. El proxy manda `id`, `nivel`, `valor` y `datos` —los números
 * crudos—; la frase la arma la app, en el idioma que corresponda. `fuente` dice
 * de qué endpoint salió el número, y se muestra: el riesgo se ve o no vale.
 */
data class Hallazgo(
    val id: String,
    val nivel: Nivel,
    val valor: Double?,
    val fuente: Fuente?,
    val datos: Map<String, Any?>,
    val evidencia: Evidencia?,
)

/**
 * De donde salio un numero: el endpoint y los campos exactos, con los nombres
 * de la documentacion. Van asi, y no en una frase, para que se puedan leer
 * igual en cualquier idioma y para que cualquiera pueda ir al endpoint a
 * comprobar la cifra. `plan` dice que plan de la API hace falta, cuando hace
 * falta uno.
 */
data class Fuente(
    val endpoint: String,
    val campos: List<String>,
    val plan: String?,
)

/**
 * La atribucion que exige quien nos da los datos, en las palabras que ellos
 * aprueban. La manda el proxy, porque es el que sabe por donde salieron los
 * datos de verdad, y se muestra pegada a los datos.
 */
data class Atribucion(
    val texto: String,
    val enlace: String,
)

/** Lo que el proxy dice de si mismo al arrancar la pantalla. */
data class Salud(
    val llaveAnalyst: Boolean,
    val falta: List<String>,
    val atribucion: Atribucion?,
)

/** La prueba on-chain de un hallazgo, cuando la hay. */
data class Evidencia(
    val txHash: String,
    val billetera: String,
    val en: String,
    val usd: Double?,
)

/** Lo que el proxy no pudo mirar, y por qué. Se muestra; no se esconde. */
data class Faltante(val id: String, val razon: String)

data class Pool(
    val direccion: String,
    val nombre: String?,
    val dex: String?,
    val reservaUsd: Double?,
    val tokenBase: String?,
)

data class LecturaDeSalida(
    val pool: Pool,
    val nivel: Nivel,
    val hallazgos: List<Hallazgo>,
    val faltantes: List<Faltante>,
    val medidoEn: String?,
    val atribucion: Atribucion?,
)

/**
 * El estado de un pool vigilado, leido en lote.
 *
 * Trae el nivel y QUE hallazgos hay, sin los numeros de cada uno: con eso basta
 * para decidir si hay que avisar, y los numeros se piden al abrir el pool. Asi
 * una revision de veinte pools sigue siendo una respuesta pequena, que es lo
 * que necesita un trabajo que corre en segundo plano cada media hora.
 */
data class EstadoVigilado(
    val direccion: String,
    val nombre: String?,
    val nivel: Nivel,
    val hallazgos: List<HallazgoBreve>,
    val faltantes: List<Faltante>,
)

data class HallazgoBreve(val id: String, val nivel: Nivel)

/**
 * Por que vale la pena despertar a alguien por un pool.
 *
 * Son tres y solo tres. Lo que no esta en esta lista no avisa: que un pool
 * MEJORE es una buena noticia, y una buena noticia no justifica una
 * notificacion.
 */
enum class RazonDeAviso { PRIMERA_REVISION, SUBIO_DE_NIVEL, HALLAZGO_NUEVO }

/** Un pool del conjunto semilla, para la lista de entrada. */
data class PoolSemilla(
    val direccion: String,
    val nombre: String?,
    val dex: String?,
    val tokenBase: String?,
)
