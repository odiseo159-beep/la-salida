package com.la_salida.ui

import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Historia
import com.la_salida.datos.Mensaje
import com.la_salida.datos.Nivel
import com.la_salida.datos.RazonDeAviso
import java.util.Locale

/**
 * Arma las frases a partir de los números crudos que manda el proxy.
 *
 * El proxy devuelve `id`, `nivel` y `datos`; el texto se escribe aquí. Así la
 * app habla español o inglés sin tocar el servidor, que es lo que hace falta
 * cuando el producto es para LatAm pero quien lo juzga lee en inglés.
 */
enum class Idioma { ES, EN;
    companion object {
        fun delSistema(): Idioma =
            if (Locale.getDefault().language == "es") ES else EN
    }
}

data class TextoHallazgo(val titular: String, val detalle: String?)
/** Un pool del que hay que avisar, ya reducido a lo que el texto necesita. */
data class AvisoDePool(
    val nombre: String,
    val nivel: Nivel,
    val razon: RazonDeAviso,
    val nuevos: List<String>,
)

data class TextoAviso(val titulo: String, val cuerpo: String)

/** La historia de un pool, ya en palabras: un título y las frases que toquen. */
data class TextoHistoria(val titulo: String, val frases: List<String>)


object Textos {

    /**
     * La pregunta, partida alrededor del monto: "¿Puedo salir con / $1,000 / ?".
     * El monto se edita ahi mismo, dentro de la frase.
     */
    fun pregunta(idioma: Idioma): String =
        if (idioma == Idioma.ES) "¿Puedo salir con" else "Can I get out with"

    /** "1000" -> "1,000". Solo digitos. */
    fun agrupar(digitos: String): String =
        digitos.reversed().chunked(3).joinToString(",").reversed()

    /** Tu monto, entero y con comas: es el que escribiste, no una medicion. */
    fun montoTuyo(usd: Double): String = "$" + agrupar(Math.round(usd).toString())

    /** El pie de la puerta: de quien es esa parte del pool. Pasado el 100 % ya no es una parte. */
    fun esTuMonto(usd: Double, parte: Double, i: Idioma): String {
        val mio = if (i == Idioma.ES) "son tus ${montoTuyo(usd)}" else "is your ${montoTuyo(usd)}"
        return when {
            parte <= 1.0 -> mio
            i == Idioma.ES -> "$mio: más que todo el pool"
            else -> "$mio: more than the whole pool"
        }
    }

    /**
     * La frase grande del detalle: lo peor que se encontro.
     *
     * `salida_vs_pool` se salta si hay otro igual de grave, porque la puerta de
     * abajo ya lo dibuja y decirlo dos veces gasta el renglon mas grande de la
     * pantalla. Menos la edad, que se queda al final: que un pool sea nuevo
     * explica poco al lado de que no quepas en el. Sin alertas no dice "todo bien": dice hasta donde se miro.
     */
    fun principal(hallazgos: List<Hallazgo>, nivel: Nivel): Hallazgo? {
        if (nivel == Nivel.INFO) return null
        val peores = hallazgos.filter { it.nivel == nivel }
        return peores.firstOrNull { it.id != "salida_vs_pool" && it.id != "edad_del_pool" }
            ?: peores.firstOrNull { it.id == "salida_vs_pool" }
            ?: peores.firstOrNull()
    }

    fun respuesta(hallazgos: List<Hallazgo>, nivel: Nivel, i: Idioma): String {
        val es = i == Idioma.ES
        val h = principal(hallazgos, nivel)
        return when {
            h == null ->
                if (es) "Sin señales en lo que pudimos leer." else "No signals in what we could read."
            h.id == "salida_vs_pool" && nivel == Nivel.ALARMA ->
                if (es) "Este pool es muy chico para tu salida." else "This pool is too small for your exit."
            h.id == "salida_vs_pool" ->
                if (es) "Tu salida es grande para este pool." else "Your exit is large for this pool."
            h.id == "edad_del_pool" ->
                if (es) "Este pool es muy nuevo." else "This pool is very new."
            else -> de(h, i).titular
        }
    }

    /**
     * La cifra de un hallazgo con escala. Todos los que la tienen son una parte
     * de algo; pasado diez veces ese algo, el numero exacto ya no informa.
     */
    fun cifra(valor: Double): String = if (valor >= 10) ">999%" else pct(valor)

    /** Los tres tramos de una escala, con los umbrales que mando el proxy. */
    fun tramos(id: String, atencion: Double, alarma: Double, i: Idioma): Triple<String, String, String> {
        val es = i == Idioma.ES
        fun entero(v: Double) = "${Math.round(v * 100)}%"
        return Triple(
            if (es) "menos de ${entero(atencion)}" else "under ${entero(atencion)}",
            if (es) "atención" else "watch",
            when {
                // La presion de venta pide ademas que haya subido de golpe. Sin
                // decirlo, un 65 % en "atencion" pareceria un error de dibujo.
                id == "presion_de_venta" ->
                    if (es) "alarma: ${entero(alarma)} y subiendo" else "alarm: ${entero(alarma)}, rising"
                else -> if (es) "alarma desde ${entero(alarma)}" else "alarm from ${entero(alarma)}"
            },
        )
    }

    fun nivel(nivel: Nivel, idioma: Idioma): String = when (idioma) {
        Idioma.ES -> when (nivel) {
            Nivel.ALARMA -> "Alarma"
            Nivel.ATENCION -> "Atención"
            Nivel.INFO -> "Sin señales"
        }
        Idioma.EN -> when (nivel) {
            Nivel.ALARMA -> "Alarm"
            Nivel.ATENCION -> "Watch"
            Nivel.INFO -> "No signals"
        }
    }

    fun de(h: Hallazgo, idioma: Idioma): TextoHallazgo = when (h.id) {
        "salida_vs_pool" -> salidaVsPool(h, idioma)
        "salida_vs_volumen" -> salidaVsVolumen(h, idioma)
        "tamano_pool" -> tamanoPool(h, idioma)
        "se_apago" -> seApago(h, idioma)
        "pool_inactivo" -> poolInactivo(h, idioma)
        "presion_de_venta" -> presionDeVenta(h, idioma)
        "edad_del_pool" -> edadDelPool(h, idioma)
        "liquidez_retirada" -> liquidezRetirada(h, idioma)
        "mismo_que_puso_retiro" -> mismoQuePuso(h, idioma)
        "concentracion" -> concentracion(h, idioma)
        else -> TextoHallazgo(h.id, null)
    }


    /**
     * El texto de la notificación.
     *
     * La regla al escribirlo: tiene que decir QUÉ pasó, no que algo pasó. Una
     * notificación que dice "revisa tus pools" obliga a abrir la app para saber
     * si valía la pena, y a la tercera vez ya nadie la abre.
     */
    fun aviso(avisos: List<AvisoDePool>, idioma: Idioma): TextoAviso {
        val es = idioma == Idioma.ES
        val peor = avisos.maxByOrNull { it.nivel.ordinal }?.nivel ?: Nivel.ATENCION
        val unico = avisos.singleOrNull()

        if (unico != null) {
            val que = unico.nuevos.firstOrNull()?.let { enUnaLinea(it, idioma) }
            // Después de un punto la frase empieza con mayúscula; después de dos puntos, no.
            val trasPunto = que?.replaceFirstChar { it.uppercase() }
            return TextoAviso(
                titulo = if (es) "${unico.nombre}: ${nivel(peor, idioma).lowercase()}"
                else "${unico.nombre}: ${nivel(peor, idioma).lowercase()}",
                cuerpo = when (unico.razon) {
                    RazonDeAviso.PRIMERA_REVISION ->
                        if (es) "Primera revisión desde que lo vigilas. ${trasPunto ?: "Hay señales."}"
                        else "First check since you started watching it. ${trasPunto ?: "There are signals."}"
                    RazonDeAviso.SUBIO_DE_NIVEL ->
                        if (es) "Empeoró. ${trasPunto ?: "Mira el detalle."}"
                        else "It got worse. ${trasPunto ?: "Open it for the detail."}"
                    RazonDeAviso.HALLAZGO_NUEVO ->
                        if (es) "Algo nuevo: ${que ?: "mira el detalle"}."
                        else "Something new: ${que ?: "open it for the detail"}."
                },
            )
        }

        // Varios pools: el resumen nombra los peores y cuenta el resto. Abrir la
        // app y mirar la lista es lo correcto aquí; no hay un pool que abrir.
        val nombres = avisos.sortedByDescending { it.nivel.ordinal }.map { it.nombre }
        val primeros = nombres.take(2).joinToString(", ")
        val resto = nombres.size - minOf(2, nombres.size)
        return TextoAviso(
            titulo = if (es) "${avisos.size} pools que vigilas empeoraron"
            else "${avisos.size} pools you watch got worse",
            cuerpo = if (es)
                if (resto > 0) "$primeros y $resto más. El peor está en ${nivel(peor, idioma).lowercase()}."
                else "$primeros. El peor está en ${nivel(peor, idioma).lowercase()}."
            else
                if (resto > 0) "$primeros and $resto more. The worst is at ${nivel(peor, idioma).lowercase()}."
                else "$primeros. The worst is at ${nivel(peor, idioma).lowercase()}.",
        )
    }

    /**
     * Un hallazgo en una línea.
     *
     * Aparte de los textos largos a propósito: ni en una notificación ni en una
     * fila de la lista cabe "Este pool se apagó: 12.400 operaciones en 24 horas
     * y 31 en las últimas 6". Y los dos sitios usan el mismo texto, para que lo
     * que te avisó y lo que ves al abrir la app digan lo mismo.
     */
    fun enUnaLinea(id: String, idioma: Idioma): String {
        val es = idioma == Idioma.ES
        return when (id) {
            "se_apago" -> if (es) "el pool se apagó" else "the pool went quiet"
            "pool_inactivo" -> if (es) "casi nadie lo opera" else "almost nobody trades it"
            "salida_vs_pool" -> if (es) "tu salida es grande para este pool" else "your exit is large for this pool"
            "salida_vs_volumen" -> if (es) "tu salida pesa mucho para lo que se mueve" else "your exit is large for what trades"
            "presion_de_venta" -> if (es) "los vendedores se adelantaron" else "sellers got ahead"
            "liquidez_retirada" -> if (es) "retiraron liquidez" else "liquidity was pulled"
            "mismo_que_puso_retiro" -> if (es) "quien puso la liquidez la retiró" else "whoever added the liquidity pulled it"
            "concentracion" -> if (es) "la tenencia está concentrada" else "holdings are concentrated"
            "edad_del_pool" -> if (es) "el pool es muy nuevo" else "the pool is very new"
            "tamano_pool" -> if (es) "el pool es chico" else "the pool is small"
            else -> id
        }
    }

    /** Lo que el proxy no pudo mirar. Se dice, no se esconde. */
    /** El mismo formato de dólares que las frases, para las etiquetas. */
    fun usdPublico(v: Double?): String = usd(v)

    /** El pie de la grafica: "7 d ago", o "now" si es el pool en vivo. */
    fun cuando(horas: Double, i: Idioma): String {
        val corto = hacePequeno(horas, i)
        return when {
            horas <= 0.0 -> corto
            i == Idioma.ES -> "hace $corto"
            else -> "$corto ago"
        }
    }

    /**
     * La edad de un punto de la serie, corta, para que quepa al lado de la
     * barra. "ahora" es SOLO el pool en vivo, que llega con edad cero exacta.
     * Una foto de hace segundos no es el presente: con un margen de 6 minutos,
     * una historia recién empezada enseñaba dos barras llamadas "ahora".
     */
    fun hacePequeno(horas: Double, i: Idioma): String {
        val es = i == Idioma.ES
        return when {
            horas <= 0.0 -> if (es) "ahora" else "now"
            horas * 60 < 1 -> "<1 min"
            horas < 1 -> "${Math.round(horas * 60)} min"
            horas < 48 -> "${Math.round(horas)} h"
            else -> "${Math.round(horas / 24)} d"
        }
    }

    /**
     * Cuánto tiene que haberse movido algo para merecer una frase.
     *
     * No es un umbral de nivel —esos viven en el proxy— sino una decisión de
     * presentación: una reserva que bajó un 0,3 % no es una noticia, y llenar
     * la pantalla de no-noticias enseña a la gente a no leerla.
     */
    const val MINIMO_PARA_CONTARLO = 0.05

    /**
     * Como `pct`, pero sin decir "100 %" de algo que no se fue del todo.
     *
     * Una reserva que cayó el 99,95 % redondea a "cayó un 100,0 %" con $1.996
     * todavía dentro. Es una cifra falsa, y justo en la frase más dramática de
     * la pantalla, que es donde más se mira.
     */
    private fun pctCambio(v: Double): String = if (v < 1.0 && v >= 0.999) "99.9%" else pct(v)

    /**
     * La historia de un pool en palabras.
     *
     * El proxy manda la serie y los cambios en números; la frase se escribe
     * aquí, igual que con los hallazgos. Y cuando no hay historia no se calla:
     * dice cómo un pool empieza a tenerla, que es algo que la persona puede
     * hacer.
     */
    fun historia(h: Historia, i: Idioma): TextoHistoria {
        val es = i == Idioma.ES
        if (h.razon == "sin_fotos") return TextoHistoria(
            if (es) "Historia" else "History",
            listOf(
                if (es)
                    "De este pool todavía no hay fotos. El proxy fotografía los de su semilla y los de una watchlist firmada: ponlo a vigilar y firma la lista, y desde ahí empieza a tener historia."
                else
                    "There are no snapshots of this pool yet. The proxy photographs the pools in its seed and the ones in a signed watchlist: watch it, sign the list, and history starts from there.",
            ),
        )
        if (h.razon == "poller_apagado") return TextoHistoria(
            if (es) "Historia" else "History",
            listOf(
                if (es)
                    "Aquí nadie está fotografiando pools ahora mismo, así que no hay historia que comparar. Esto no se arregla desde el teléfono."
                else
                    "Nothing is photographing pools here right now, so there is no history to compare. This is not something you can fix from the phone.",
            ),
        )
        if (h.razon != null) return TextoHistoria(
            if (es) "Historia" else "History",
            listOf(
                if (es) "La historia guardada no se pudo leer."
                else "The stored history could not be read.",
            ),
        )

        val titulo = if (es) "Cambios desde hace ${vivido(h.desdeHoras ?: 0.0, i)}"
        else "Changes since ${vivido(h.desdeHoras ?: 0.0, i)} ago"

        val frases = mutableListOf<String>()
        h.cambios["reservaUsd"]?.share?.let { cambio ->
            val c = h.cambios["reservaUsd"]!!
            if (kotlin.math.abs(cambio) >= MINIMO_PARA_CONTARLO) frases += if (es)
                "La reserva ${if (cambio < 0) "cayó" else "subió"} un ${pctCambio(kotlin.math.abs(cambio))}: de ${usd(c.de)} a ${usd(c.a)}."
            else
                "The reserve ${if (cambio < 0) "fell" else "rose"} ${pctCambio(kotlin.math.abs(cambio))}: from ${usd(c.de)} to ${usd(c.a)}."
        }
        h.cambios["shareVendedores24"]?.salto?.let { salto ->
            val c = h.cambios["shareVendedores24"]!!
            if (kotlin.math.abs(salto) >= MINIMO_PARA_CONTARLO) frases += if (es)
                "Los vendedores pasaron del ${pct(c.de)} al ${pct(c.a)} de quienes se mueven en 24 horas."
            else
                "Sellers went from ${pct(c.de)} to ${pct(c.a)} of those moving in 24 hours."
        }
        h.cambios["top10"]?.salto?.let { salto ->
            val c = h.cambios["top10"]!!
            if (kotlin.math.abs(salto) >= MINIMO_PARA_CONTARLO) frases += if (es)
                "Las 10 mayores billeteras pasaron del ${pct(c.de)} al ${pct(c.a)} del suministro."
            else
                "The 10 largest wallets went from ${pct(c.de)} to ${pct(c.a)} of the supply."
        }
        h.cambios["volumen24"]?.share?.let { cambio ->
            if (kotlin.math.abs(cambio) >= MINIMO_PARA_CONTARLO) frases += if (es)
                "El volumen de 24 horas ${if (cambio < 0) "cayó" else "subió"} un ${pctCambio(kotlin.math.abs(cambio))}."
            else
                "24-hour volume ${if (cambio < 0) "fell" else "rose"} ${pctCambio(kotlin.math.abs(cambio))}."
        }
        h.cambios["precioUsd"]?.share?.let { cambio ->
            if (kotlin.math.abs(cambio) >= MINIMO_PARA_CONTARLO) frases += if (es)
                "El precio ${if (cambio < 0) "cayó" else "subió"} un ${pctCambio(kotlin.math.abs(cambio))}."
            else
                "The price ${if (cambio < 0) "fell" else "rose"} ${pctCambio(kotlin.math.abs(cambio))}."
        }

        if (frases.isEmpty()) frases += if (es)
            "Nada se movió lo bastante como para contarlo."
        else
            "Nothing moved enough to be worth saying."
        return TextoHistoria(titulo, frases)
    }

    /**
     * La linea que dice qué mira la app y qué NO mira, en el primer pantallazo.
     *
     * Existe porque quien abre esto por primera vez ve una lista de pools y dos
     * campos, y no tiene cómo saber que la cifra que decide de verdad —el
     * impacto real de tu swap— sale de cotizarlo, no de aquí. Decirlo al frente
     * es más honesto que esconderlo en el README.
     */
    fun queMira(idioma: Idioma): String = if (idioma == Idioma.ES)
        "Mira profundidad, demanda y quién está vendiendo. No cotiza tu swap."
    else
        "It looks at depth, demand and who is selling. It does not quote your swap."

    /**
     * Como se llama un hallazgo cuando hay que nombrarlo sin poder mostrarlo.
     *
     * Visto en el emulador: dos hallazgos que faltan por la misma razon daban
     * dos lineas identicas —"Reading this needs an Analyst-plan key." dos
     * veces— sin decir que era lo que no se pudo mirar. Una lista de cosas que
     * faltan tiene que decir que falta.
     */
    fun nombreDeHallazgo(id: String, i: Idioma): String {
        val es = i == Idioma.ES
        return when (id) {
            "salida_vs_pool" -> if (es) "Tu salida frente al pool" else "Your exit against the pool"
            "salida_vs_volumen" -> if (es) "Tu salida frente a lo que se mueve" else "Your exit against what trades"
            "tamano_pool" -> if (es) "El tamaño del pool" else "The pool's size"
            "se_apago" -> if (es) "Si el pool se apagó" else "Whether the pool went quiet"
            "pool_inactivo" -> if (es) "Si el pool está parado" else "Whether the pool is idle"
            "presion_de_venta" -> if (es) "La presión de venta" else "Sell pressure"
            "edad_del_pool" -> if (es) "La edad del pool" else "The pool's age"
            "liquidez_retirada" -> if (es) "Los retiros de liquidez" else "Liquidity removals"
            "mismo_que_puso_retiro" -> if (es) "Si quien puso la liquidez la retiró" else "Whether whoever added the liquidity pulled it"
            "concentracion" -> if (es) "La concentración en pocas billeteras" else "Concentration in a few wallets"
            else -> id
        }
    }

    fun faltante(id: String, razon: String, idioma: Idioma): String = when (razon) {
        "dex_no_cubierto" -> if (idioma == Idioma.ES)
            "Los retiros de liquidez solo se pueden ver en PumpSwap y Meteora DAMM V2. En este DEX, no."
        else
            "Liquidity removals are only visible on PumpSwap and Meteora DAMM V2, not on this DEX."
        "sin_llave" -> if (idioma == Idioma.ES)
            "Hace falta una llave de plan Analyst para leer esto."
        else
            "Reading this needs an Analyst-plan key."
        "no_en_lote" -> if (idioma == Idioma.ES)
            "Al vigilar varios pools esto no se pide: es una llamada por pool. Abre el pool y se mira."
        else
            "Watching several pools does not request this: it is one call per pool. Open the pool to check it."
        "llave_rechazada" -> if (idioma == Idioma.ES)
            "La llave fue rechazada."
        else
            "The key was rejected."
        "sin_datos" -> if (idioma == Idioma.ES)
            "Todavía no hay datos de este token. Suele pasar con los recién creados."
        else
            "There is no data for this token yet. That is common with brand new ones."
        "no_respondio" -> if (idioma == Idioma.ES)
            "No respondió esta vez. Vuelve a abrir el pool en un momento."
        else
            "It did not answer this time. Open the pool again in a moment."
        else -> if (idioma == Idioma.ES) "Sin datos para $id." else "No data for $id."
    }

    /**
     * Lo que se le dice a la persona cuando algo falla o algo pasó.
     *
     * El mismo trato que los hallazgos: el proxy manda un id y la frase se
     * escribe aquí. Así una app en inglés no enseña el castellano del servidor
     * en cuanto se cae la fuente de datos.
     *
     * Solo tienen frase propia los casos que alguien puede provocar o resolver.
     * Los demás —una red no soportada, un size negativo, una ruta que no
     * existe— son errores de programación que esta app no puede cometer: si
     * aparecen, lo útil es ver el id, no una frase amable que esconda cuál fue.
     *
     * `tools/verificar-errores.mjs` compara estos ids contra los que el proxy
     * declara, en las dos direcciones.
     */
    fun mensaje(m: Mensaje, idioma: Idioma): String {
        val es = idioma == Idioma.ES
        return when (m.id) {
            // --- lo que contesta el proxy ---
            "pool_no_encontrado" ->
                if (es) "No encontramos ese pool." else "We could not find that pool."
            "token_sin_pools" ->
                if (es) "Ese token no tiene ningún pool que podamos leer."
                else "That token has no pool we can read."
            "token_invalido", "pool_invalido", "direccion_invalida" ->
                if (es) "Esa no parece una dirección de Solana."
                else "That does not look like a Solana address."
            "fuente_fallo" ->
                if (es) "La fuente de datos no contestó. Prueba otra vez en un momento."
                else "The data source did not answer. Try again in a moment."
            "demasiadas_peticiones" ->
                if (es) "Demasiadas peticiones seguidas. Espera un minuto."
                else "Too many requests in a row. Wait a minute."
            "demasiados_pools" ->
                if (es) "Estás vigilando demasiados pools."
                else "You are watching too many pools."
            "firma_vencida" ->
                if (es) "La firma caducó. Firma de nuevo." else "The signature expired. Sign again."
            "firma_invalida" ->
                if (es) "La firma no corresponde a esa billetera."
                else "The signature does not match that wallet."

            // --- lo que decide la app, sin preguntar al proxy ---
            "token_corto" ->
                if (es) "Esa no parece una dirección de token de Solana."
                else "That does not look like a Solana token address."
            "sin_billetera_o_pools" ->
                if (es) "Conecta la billetera y marca al menos un pool."
                else "Connect the wallet and mark at least one pool."
            "sin_watchlist" ->
                if (es) "Primero firma la watchlist: es lo que dice qué vigilar."
                else "Sign the watchlist first: it is what says what to watch."
            "sin_conexion" ->
                if (es) "No se pudo hablar con el proxy."
                else "Could not reach the proxy."

            // --- la billetera ---
            "firma_rechazada" ->
                if (es) "La firma falló (${m.detalle})." else "Signing failed (${m.detalle})."
            "fallo_billetera" ->
                if (es) "La billetera falló (${m.detalle})." else "The wallet failed (${m.detalle})."
            "firma_corta" ->
                if (es) "La billetera devolvió ${m.numero} bytes; una firma tiene 64."
                else "The wallet returned ${m.numero} bytes; a signature is 64."

            // --- lo que salió bien ---
            "watchlist_firmada" ->
                if (es) "Watchlist firmada: ${m.numero} ${if (m.numero == 1) "pool" else "pools"}."
                else "Watchlist signed: ${m.numero} ${if (m.numero == 1) "pool" else "pools"}."
            "revisando" ->
                if (es) "Revisando ${m.numero} ${if (m.numero == 1) "pool" else "pools"}…" else "Checking ${m.numero} ${if (m.numero == 1) "pool" else "pools"}…"

            // Un id sin frase se enseña como id: es un fallo que no deberíamos
            // poder provocar, y esconderlo detrás de «algo salió mal» le quita
            // a quien lo vea lo único que sirve para arreglarlo.
            else ->
                if (es) "El proxy rechazó la petición (${m.id})."
                else "The proxy rejected the request (${m.id})."
        }
    }

    // ---------- cada hallazgo ----------

    private fun salidaVsPool(h: Hallazgo, i: Idioma): TextoHallazgo {
        val share = h.dbl("share") ?: 0.0
        val posicion = h.dbl("posicionUsd")
        val reserva = h.dbl("reservaUsd")
        val cabe = h.nivel == Nivel.INFO
        return if (i == Idioma.ES) TextoHallazgo(
            if (cabe) "Tu salida es ${pct(share)} del pool. Cabe."
            else "Tu salida es ${pct(share)} de todo el pool.",
            "Quieres sacar ${usd(posicion)} de un pool que tiene ${usd(reserva)} en total.",
        ) else TextoHallazgo(
            if (cabe) "Your exit is ${pct(share)} of the pool. It fits."
            else "Your exit is ${pct(share)} of the entire pool.",
            "You want to take out ${usd(posicion)} from a pool holding ${usd(reserva)} in all.",
        )
    }

    /**
     * La reserva dice si cabes; esto dice si hay con quién. Son dos preguntas
     * distintas y por eso son dos hallazgos: un pool con reserva de sobra y sin
     * volumen deja que el anterior diga "cabe" y aun así no se sale.
     *
     * `porRitmo` dice que el día no se midió contra las 24 horas sino contra el
     * ritmo de las últimas 6, porque era menor. Cuando pasa hay que decirlo, o
     * la cifra contradice a `se_apago` sin explicar por qué.
     */
    private fun salidaVsVolumen(h: Hallazgo, i: Idioma): TextoHallazgo {
        val share = h.dbl("share") ?: 0.0
        val posicion = h.dbl("posicionUsd")
        val dia = h.dbl("volumenDia")
        val veinticuatro = h.dbl("volumen24")
        val porRitmo = h.datos["porRitmo"] == true
        // Por debajo de 24 h de vida el pool no tiene un día: lo dice el proxy
        // con `desdeQueAbrio`, no lo deduce la app. Si además manda el ritmo de
        // 6 h, el denominador es un día proyectado y la frase sigue hablando de
        // día; solo cuando el denominador ES la vida entera cambia el titular.
        val desdeQueAbrio = h.datos["desdeQueAbrio"] == true
        val vidaEntera = desdeQueAbrio && !porRitmo
        val cuanto = vivido(h.dbl("edadHoras") ?: 0.0, i)
        val pasaElDia = share >= 1.0
        // Con menos de un día de datos no se tranquiliza a nadie.
        val hayEspacio = h.nivel == Nivel.INFO && !desdeQueAbrio
        return if (i == Idioma.ES) TextoHallazgo(
            when {
                vidaEntera && pasaElDia -> "Tu salida es más de lo que este pool lleva movido desde que abrió."
                vidaEntera -> "Tu salida es ${pct(share)} de lo que este pool lleva movido desde que abrió."
                pasaElDia -> "Tu salida es más de lo que este pool mueve en un día."
                hayEspacio -> "Tu salida es ${pct(share)} de lo que se mueve en un día. Hay espacio."
                else -> "Tu salida es ${pct(share)} de todo lo que este pool mueve en un día."
            },
            when {
                porRitmo && desdeQueAbrio ->
                    "Quieres sacar ${usd(posicion)} de un pool que va a ${usd(dia)} por día: el ritmo de las últimas 6 horas, no los ${usd(veinticuatro)} que lleva movidos desde que abrió hace $cuanto."
                porRitmo ->
                    "Quieres sacar ${usd(posicion)} de un pool que va a ${usd(dia)} por día: el ritmo de las últimas 6 horas, no los ${usd(veinticuatro)} de las últimas 24."
                desdeQueAbrio ->
                    "Quieres sacar ${usd(posicion)} de un pool que lleva movidos ${usd(dia)} desde que abrió hace $cuanto. Menos de un día de vida: no hay un día entero con el que compararlo."
                else ->
                    "Quieres sacar ${usd(posicion)} de un pool que movió ${usd(dia)} en 24 horas."
            },
        ) else TextoHallazgo(
            when {
                vidaEntera && pasaElDia -> "Your exit is more than this pool has traded since it opened."
                vidaEntera -> "Your exit is ${pct(share)} of everything this pool has traded since it opened."
                pasaElDia -> "Your exit is more than this pool trades in a day."
                hayEspacio -> "Your exit is ${pct(share)} of a day's trading. There is room."
                else -> "Your exit is ${pct(share)} of everything this pool trades in a day."
            },
            when {
                porRitmo && desdeQueAbrio ->
                    "You want ${usd(posicion)} out of a pool trading at ${usd(dia)} a day — the pace of the last 6 hours, not the ${usd(veinticuatro)} it has traded since it opened $cuanto ago."
                porRitmo ->
                    "You want ${usd(posicion)} out of a pool trading at ${usd(dia)} a day — the pace of the last 6 hours, not the ${usd(veinticuatro)} of the last 24."
                desdeQueAbrio ->
                    "You want ${usd(posicion)} out of a pool that has traded ${usd(dia)} since it opened $cuanto ago. Less than a day old: there is no full day to compare it against."
                else ->
                    "You want ${usd(posicion)} out of a pool that moved ${usd(dia)} in 24 hours."
            },
        )
    }

    private fun tamanoPool(h: Hallazgo, i: Idioma): TextoHallazgo {
        val reserva = h.dbl("reservaUsd")
        return if (i == Idioma.ES) TextoHallazgo(
            "El pool tiene ${usd(reserva)}.",
            "Dinos cuánto quieres sacar y te decimos qué porcentaje del pool es.",
        ) else TextoHallazgo(
            "The pool holds ${usd(reserva)}.",
            "Tell us how much you want out and we'll tell you what share of the pool that is.",
        )
    }

    private fun seApago(h: Hallazgo, i: Idioma): TextoHallazgo {
        val op24 = h.lng("operaciones24")
        val op6 = h.lng("operaciones6")
        val esperadas = h.lng("esperadas6")
        val muerto = h.nivel == Nivel.ALARMA
        return if (i == Idioma.ES) TextoHallazgo(
            if (muerto) "Este pool se apagó: ${miles(op24)} operaciones en 24 horas y ${miles(op6)} en las últimas 6."
            else "El movimiento está cayendo: ${miles(op6)} operaciones en 6 horas, contra las ${miles(esperadas)} del ritmo del día.",
            if (muerto) "El volumen de 24 horas que ves ya no dice nada de si puedes salir hoy."
            else "Sigue operándose, pero más lento que hace unas horas.",
        ) else TextoHallazgo(
            if (muerto) "This pool went quiet: ${miles(op24)} trades in 24 hours and ${miles(op6)} in the last 6."
            else "Activity is falling: ${miles(op6)} trades in 6 hours against the ${miles(esperadas)} the day's pace implies.",
            if (muerto) "The 24-hour volume you see says nothing about whether you can get out today."
            else "It still trades, just slower than a few hours ago.",
        )
    }

    private fun poolInactivo(h: Hallazgo, i: Idioma): TextoHallazgo {
        val p = h.lng("participantes24")
        return if (i == Idioma.ES) TextoHallazgo(
            if (p == 0L) "Nadie operó este pool en 24 horas."
            else "Solo ${miles(p)} billeteras operaron este pool en 24 horas.",
            "Un pool que casi no se mueve es un pool del que cuesta salir: no hay quien te compre.",
        ) else TextoHallazgo(
            if (p == 0L) "Nobody traded this pool in 24 hours."
            else "Only ${miles(p)} wallets traded this pool in 24 hours.",
            "A pool that barely moves is a pool that is hard to leave: there is nobody to buy from you.",
        )
    }

    /**
     * La ventana de tiempo, dicha en el idioma de quien mira.
     *
     * El proxy manda la llave cruda de la API (m5, h1, h6, h24) y no una frase,
     * porque una frase viajaria en castellano tambien para quien lee en ingles.
     */
    private fun ventana(clave: String?, i: Idioma): String = when (clave) {
        "m5" -> if (i == Idioma.ES) "5 minutos" else "5 minutes"
        "m15" -> if (i == Idioma.ES) "15 minutos" else "15 minutes"
        "m30" -> if (i == Idioma.ES) "30 minutos" else "30 minutes"
        "h1" -> if (i == Idioma.ES) "1 hora" else "1 hour"
        "h6" -> if (i == Idioma.ES) "6 horas" else "6 hours"
        "h24" -> if (i == Idioma.ES) "24 horas" else "24 hours"
        null -> ""
        // Una ventana que no conocemos se muestra tal cual antes que mentir.
        else -> clave
    }

    /**
     * Debajo de esto mandan los compradores y la frase no puede decir "parejos".
     * Es el espejo del umbral de atencion (55 % vendiendo). Nivel INFO solo
     * significa que no hay alerta: con 3 vendedores y 59 compradores la app
     * afirmaba que estaban parejos.
     */
    private const val MINIMO_PAREJO = 0.45

    private fun presionDeVenta(h: Hallazgo, i: Idioma): TextoHallazgo {
        val corto = h.dbl("shareCorto") ?: 0.0
        val largo = h.dbl("shareLargo") ?: 0.0
        val vc = h.lng("vendedoresCorto")
        val cc = h.lng("compradoresCorto")
        val ventanaCorta = ventana(h.str("ventanaCorta"), i)
        val salto = corto - largo >= 0.10
        return if (i == Idioma.ES) TextoHallazgo(
            when {
                salto -> "Los vendedores pasaron de ${pct(largo)} a ${pct(corto)} en ${ventanaCorta}."
                h.nivel == Nivel.INFO && corto < MINIMO_PAREJO ->
                    "Hay más compradores que vendedores: ${pct(corto)} vendiendo."
                h.nivel == Nivel.INFO -> "Vendedores y compradores parejos: ${pct(corto)} vendiendo."
                else -> "${pct(corto)} de los que se mueven están vendiendo."
            },
            "En $ventanaCorta: ${miles(vc)} vendedores únicos contra ${miles(cc)} compradores.",
        ) else TextoHallazgo(
            when {
                salto -> "Sellers went from ${pct(largo)} to ${pct(corto)} over ${ventanaCorta}."
                h.nivel == Nivel.INFO && corto < MINIMO_PAREJO ->
                    "Buyers outnumber sellers: ${pct(corto)} selling."
                h.nivel == Nivel.INFO -> "Sellers and buyers are even: ${pct(corto)} selling."
                else -> "${pct(corto)} of those moving are selling."
            },
            "Over $ventanaCorta: ${miles(vc)} unique sellers against ${miles(cc)} buyers.",
        )
    }

    private fun edadDelPool(h: Hallazgo, i: Idioma): TextoHallazgo {
        val horas = h.dbl("horas") ?: 0.0
        val joven = h.nivel == Nivel.ATENCION
        val cuanto = vivido(horas, i)
        return if (i == Idioma.ES) TextoHallazgo(
            if (horas < 1) "El pool nació hace $cuanto." else "El pool tiene $cuanto.",
            if (joven) "Un pool de menos de un día no tiene historia con la que compararlo."
            else "Hay historia suficiente para comparar.",
        ) else TextoHallazgo(
            if (horas < 1) "The pool was born $cuanto ago." else "The pool is $cuanto old.",
            if (joven) "A pool under a day old has no history to compare it against."
            else "There is enough history to compare.",
        )
    }

    private fun liquidezRetirada(h: Hallazgo, i: Idioma): TextoHallazgo {
        val neto = h.dbl("netoUsd")
        val parcial = h.datos["completo"] == false
        val nota = if (parcial) {
            if (i == Idioma.ES) " Hay más eventos de los que alcanzamos a leer, así que el total puede ser mayor."
            else " There are more events than we read, so the total may be higher."
        } else ""
        return if (i == Idioma.ES) TextoHallazgo(
            "Se retiraron ${usd(neto)} netos de liquidez en 24 horas.",
            "Retirado menos agregado, en las últimas 24 horas.$nota",
        ) else TextoHallazgo(
            "${usd(neto)} of liquidity was removed, net, in 24 hours.",
            "Removed minus added, over the last 24 hours.$nota",
        )
    }

    private fun mismoQuePuso(h: Hallazgo, i: Idioma): TextoHallazgo {
        val monto = h.dbl("usd")
        val share = h.dbl("share") ?: 0.0
        return if (i == Idioma.ES) TextoHallazgo(
            "La misma billetera que puso la liquidez la retiró.",
            "Sacó ${usd(monto)}, que es ${pct(share)} de lo que el pool tiene hoy.",
        ) else TextoHallazgo(
            "The same wallet that added the liquidity took it out.",
            "It removed ${usd(monto)}, which is ${pct(share)} of what the pool holds today.",
        )
    }

    private fun concentracion(h: Hallazgo, i: Idioma): TextoHallazgo {
        val top10 = h.dbl("top10") ?: 0.0
        val repartido = h.nivel == Nivel.INFO
        return if (i == Idioma.ES) TextoHallazgo(
            "Las 10 billeteras más grandes tienen ${pct(top10)} del suministro.",
            if (repartido) "Sin contar los pools. El suministro está repartido."
            else "Sin contar los pools. Si una de ellas vende, sales detrás de ella.",
        ) else TextoHallazgo(
            "The 10 largest wallets hold ${pct(top10)} of the supply.",
            if (repartido) "Not counting the pools. The supply is spread out."
            else "Not counting the pools. If one of them sells, you are leaving behind it.",
        )
    }

    // ---------- formato ----------

    /**
     * Cuánto lleva vivo un pool, en palabras. Lo usan `edad_del_pool` y
     * `salida_vs_volumen`: si cada uno redondeara a su manera, la misma
     * pantalla podría decir "8 horas" en una ficha y "7 horas" en la de al
     * lado. El redondeo es el mismo que el del proxy en `vivido()`.
     */
    private fun vivido(horas: Double, i: Idioma): String {
        // El singular importa: un pool de 70 minutos redondea a 1, y "1 horas"
        // se lee en dos fichas a la vez (`edad_del_pool` y este hallazgo).
        fun unidad(n: Long, uno: String, varios: String) = "$n ${if (n == 1L) uno else varios}"
        // Por debajo de medio minuto el redondeo da 0, y "hace 0 minutos" se lee
        // roto. En `nuevos` hay pools de dos minutos, asi que esto se alcanza.
        val reciennacido = horas * 3600 < 30
        return if (i == Idioma.ES) when {
            reciennacido -> "menos de un minuto"
            horas < 1 -> unidad(Math.round(horas * 60), "minuto", "minutos")
            horas < 48 -> unidad(Math.round(horas), "hora", "horas")
            else -> unidad(Math.round(horas / 24), "día", "días")
        } else when {
            reciennacido -> "less than a minute"
            horas < 1 -> unidad(Math.round(horas * 60), "minute", "minutes")
            horas < 48 -> unidad(Math.round(horas), "hour", "hours")
            else -> unidad(Math.round(horas / 24), "day", "days")
        }
    }

    private fun pct(v: Double): String =
        String.format(Locale.US, if (v < 0.01) "%.2f%%" else "%.1f%%", v * 100)

    private fun usd(v: Double?): String = when {
        v == null -> "—"
        v >= 1_000_000 -> String.format(Locale.US, "$%.2fM", v / 1_000_000)
        v >= 1_000 -> String.format(Locale.US, "$%.1fk", v / 1_000)
        else -> String.format(Locale.US, "$%.2f", v)
    }

    private fun miles(v: Long): String = String.format(Locale.US, "%,d", v)
}

private fun Hallazgo.dbl(clave: String): Double? = when (val v = datos[clave]) {
    is Number -> v.toDouble()
    is String -> v.toDoubleOrNull()
    else -> null
}

private fun Hallazgo.lng(clave: String): Long = when (val v = datos[clave]) {
    is Number -> v.toLong()
    is String -> v.toLongOrNull() ?: 0L
    else -> 0L
}

private fun Hallazgo.str(clave: String): String? = datos[clave] as? String
