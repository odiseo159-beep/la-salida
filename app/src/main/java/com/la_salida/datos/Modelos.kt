package com.la_salida.datos

/**
 * Algo que hay que decirle a la persona: un error o un aviso de que algo salió.
 *
 * Guarda el id, no la frase. El mismo motivo que los hallazgos: el proxy manda
 * ids y números, y la frase se escribe en Textos.kt, en el idioma del teléfono.
 * Si el estado guardara la frase, la app en inglés enseñaría el castellano del
 * servidor en cuanto algo fallara.
 *
 * `numero` es para las frases que cuentan algo (cuántos pools); `detalle` para
 * un código técnico que no se traduce (el de la billetera, por ejemplo).
 */
data class Mensaje(
    val id: String,
    val numero: Int? = null,
    val detalle: String? = null,
)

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
    /** Desde donde este numero es atencion y desde donde alarma, si tiene escala. */
    val escala: Escala? = null,
)

/**
 * Los dos umbrales con los que el proxy juzgo un hallazgo.
 *
 * Los manda el proxy y la app no los repite: un umbral escrito en dos sitios es
 * como la pantalla empieza a dibujar la alarma en un lugar distinto del que la
 * dispara. No todos los hallazgos tienen escala —la edad va al reves, y que un
 * pool se apague depende de dos numeros a la vez—: esos llegan sin ella.
 */
data class Escala(val atencion: Double, val alarma: Double)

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

/**
 * Lo que la billetera conectada tiene en mainnet y es propio de Seeker.
 *
 * La app firma en devnet, pero la llave pública es la misma en todas las redes:
 * el proxy lee SKR y el Genesis Token en mainnet, que es donde existen. Cada
 * campo puede ser null: mainnet no contestó, y eso se dice, no se inventa.
 */
data class BilleteraSeeker(
    val skrSaldo: Double?,
    val skrPrecioUsd: Double?,
    val skrValorUsd: Double?,
    val skrMint: String,
    /** null: no se pudo preguntar a mainnet. */
    val tieneGenesis: Boolean?,
)

/** Qué dijo el proxy del Genesis Token al guardar la watchlist firmada. */
data class VerificacionSeeker(
    val verificado: Boolean,
    /** sin_genesis, genesis_ya_usado o mainnet_no_responde. */
    val razon: String?,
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

/**
 * Un punto de la serie que el proxy fue anotando. La edad viene en HORAS y no
 * como fecha: asi la app no parsea fechas ni se pelea con zonas horarias, y
 * reusa la misma frase de duracion que ya escribe para la edad del pool.
 *
 * Todo es nullable menos la edad: una foto vieja puede no traer un campo que
 * se agrego despues, y un hueco se dibuja como hueco, no como cero.
 */
data class PuntoDeHistoria(
    val haceHoras: Double,
    val reservaUsd: Double?,
    val precioUsd: Double?,
    val volumen24: Double?,
    val shareVendedores24: Double?,
    val top10: Double?,
)

/**
 * De cuanto a cuanto fue algo entre la foto mas vieja y AHORA.
 *
 * `share` para lo que se mide en porcentaje de si mismo (una reserva que cae
 * un 18 %); `salto` para lo que ya ES un porcentaje y se mueve en puntos (los
 * vendedores, la concentracion). Viene uno de los dos, nunca los dos.
 */
data class CambioDeHistoria(
    val de: Double,
    val a: Double,
    val share: Double?,
    val salto: Double?,
)

/**
 * La historia de un pool: lo que el proxy anoto, mas el presente.
 *
 * Existe porque hay senales que NO tienen historia en ninguna API —la
 * concentracion en las 10 mayores billeteras y la presion de venta solo vienen
 * con el valor de hoy—. Si queremos poder decir "esto empeoro", alguien tuvo
 * que anotarlo antes. Eso es lo unico que esta app tiene y la API no.
 *
 * `razon` dice por que no hay historia, cuando no hay. No se esconde: un pool
 * sin fotos lo dice y explica como empieza a tenerlas.
 */
data class Historia(
    val razon: String?,
    val cuantas: Int,
    val desdeHoras: Double?,
    val puntos: List<PuntoDeHistoria>,
    val cambios: Map<String, CambioDeHistoria>,
)

data class LecturaDeSalida(
    val pool: Pool,
    val nivel: Nivel,
    val hallazgos: List<Hallazgo>,
    val faltantes: List<Faltante>,
    val medidoEn: String?,
    val atribucion: Atribucion?,
    /**
     * Nullable a proposito: un APK nuevo contra un proxy viejo no recibe este
     * campo, y eso NO es lo mismo que "no hay historia" (que llega con razon).
     * Ausente se dibuja como nada; con razon se dibuja la explicacion.
     */
    val historia: Historia? = null,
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
    /** Para decir en la fila que parte del pool es tu salida. */
    val reservaUsd: Double? = null,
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

