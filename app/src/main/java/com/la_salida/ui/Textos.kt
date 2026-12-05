package com.la_salida.ui

import com.la_salida.datos.Hallazgo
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


object Textos {

    fun titulo(idioma: Idioma): String =
        if (idioma == Idioma.ES) "¿Puedo salir?" else "Can I get out?"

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
            return TextoAviso(
                titulo = if (es) "${unico.nombre}: ${nivel(peor, idioma).lowercase()}"
                else "${unico.nombre}: ${nivel(peor, idioma).lowercase()}",
                cuerpo = when (unico.razon) {
                    RazonDeAviso.PRIMERA_REVISION ->
                        if (es) "Primera revisión desde que lo vigilas. ${que ?: "Hay señales."}"
                        else "First check since you started watching it. ${que ?: "There are signals."}"
                    RazonDeAviso.SUBIO_DE_NIVEL ->
                        if (es) "Empeoró. ${que ?: "Mira el detalle."}"
                        else "It got worse. ${que ?: "Open it for the detail."}"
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
            "salida_vs_pool" -> if (es) "tu salida ya no cabe en el pool" else "your exit no longer fits the pool"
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
        else -> if (idioma == Idioma.ES) "Sin datos para $id." else "No data for $id."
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
                h.nivel == Nivel.INFO -> "Vendedores y compradores parejos: ${pct(corto)} vendiendo."
                else -> "${pct(corto)} de los que se mueven están vendiendo."
            },
            "En $ventanaCorta: ${miles(vc)} vendedores únicos contra ${miles(cc)} compradores.",
        ) else TextoHallazgo(
            when {
                salto -> "Sellers went from ${pct(largo)} to ${pct(corto)} over ${ventanaCorta}."
                h.nivel == Nivel.INFO -> "Sellers and buyers are even: ${pct(corto)} selling."
                else -> "${pct(corto)} of those moving are selling."
            },
            "Over $ventanaCorta: ${miles(vc)} unique sellers against ${miles(cc)} buyers.",
        )
    }

    private fun edadDelPool(h: Hallazgo, i: Idioma): TextoHallazgo {
        val horas = h.dbl("horas") ?: 0.0
        val joven = h.nivel == Nivel.ATENCION
        val cuanto = if (i == Idioma.ES) when {
            horas < 1 -> "${Math.round(horas * 60)} minutos"
            horas < 48 -> "${Math.round(horas)} horas"
            else -> "${Math.round(horas / 24)} días"
        } else when {
            horas < 1 -> "${Math.round(horas * 60)} minutes"
            horas < 48 -> "${Math.round(horas)} hours"
            else -> "${Math.round(horas / 24)} days"
        }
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
            if (repartido) "El suministro está repartido." else "Si una de ellas vende, sales detrás de ella.",
        ) else TextoHallazgo(
            "The 10 largest wallets hold ${pct(top10)} of the supply.",
            if (repartido) "The supply is spread out." else "If one of them sells, you are leaving behind it.",
        )
    }

    // ---------- formato ----------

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
