package com.la_salida

import com.la_salida.datos.Api
import com.la_salida.datos.Mensaje
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Lo que se ve cuando algo falla.
 *
 * Existe porque el error es la única parte de la app que escribe el servidor, y
 * el servidor no sabe en qué idioma está el teléfono. Antes de esto, un 502
 * ponía «La fuente de datos falló.» en una app en inglés.
 */
class MensajeTest {

    /** Los ids que el proxy declara en `proxy/src/errores.js`. */
    private val delProxy = listOf(
        "red_no_soportada", "pool_invalido", "token_invalido", "direccion_invalida",
        "tamano_invalido", "pools_vacio", "demasiados_pools", "fuente_invalida",
        "cuerpo_ilegible", "firma_vencida", "firma_invalida", "pool_no_encontrado",
        "token_sin_pools", "ruta_no_servida", "demasiadas_peticiones", "fuente_fallo",
    )

    /** Los que decide la app sola. */
    private val deLaApp = listOf(
        "token_corto", "sin_billetera_o_pools", "sin_watchlist", "sin_conexion",
        "proxy_dijo_que_no",
    )

    @Test
    fun `todo id tiene frase en los dos idiomas`() {
        for (id in delProxy + deLaApp) {
            for (idioma in Idioma.entries) {
                val frase = Textos.mensaje(Mensaje(id), idioma)
                assertTrue("$id en $idioma no dice nada", frase.isNotBlank())
                assertTrue("$id en $idioma deja un hueco sin rellenar: $frase", !frase.contains("null"))
            }
        }
    }

    /** Las que salen en cámara: la franja del encabezado y los noes de la billetera. */
    private val enCamara = listOf(
        "watchlist_firmada", "revisando", "firma_rechazada", "fallo_billetera", "firma_corta",
    )

    private val todos get() = delProxy + deLaApp + enCamara

    @Test
    fun `en ingles no se cuela castellano`() {
        val delatores = listOf(
            "ó", "é", "í", "á", "ñ", "¿",
            // Castellano sin tilde, que es el que se escapa de una revisión a ojo.
            " no se ", " La fuente ", " pool debe ", " Conecta ", " billetera", " firma ",
            " Watchlist firmada", " Revisando", " del ", " de la ",
        )
        for (id in todos) {
            val frase = Textos.mensaje(Mensaje(id, numero = 3, detalle = "X"), Idioma.EN)
            for (d in delatores) {
                assertTrue("se coló castellano ($d) en $id: $frase", !frase.contains(d))
            }
        }
    }

    /**
     * Una frase igual en los dos idiomas es una que alguien olvidó traducir.
     *
     * La excepción es la genérica, que es la misma estructura con el id dentro;
     * esa se comprueba aparte.
     */
    @Test
    fun `ninguna frase es la misma en los dos idiomas`() {
        for (id in todos) {
            val m = Mensaje(id, numero = 3, detalle = "X")
            val es = Textos.mensaje(m, Idioma.ES)
            val en = Textos.mensaje(m, Idioma.EN)
            assertTrue("$id dice lo mismo en los dos idiomas: $es", es != en)
        }
    }

    @Test
    fun `las frases con numero lo ponen`() {
        for (id in listOf("watchlist_firmada", "revisando", "firma_corta")) {
            for (idioma in Idioma.entries) {
                val frase = Textos.mensaje(Mensaje(id, numero = 7), idioma)
                assertTrue("$id en $idioma no dice cuántos: $frase", frase.contains("7"))
            }
        }
    }

    @Test
    fun `las frases con detalle lo ponen`() {
        for (id in listOf("firma_rechazada", "fallo_billetera")) {
            for (idioma in Idioma.entries) {
                val frase = Textos.mensaje(Mensaje(id, detalle = "CANCELADO"), idioma)
                assertTrue("$id en $idioma esconde el código: $frase", frase.contains("CANCELADO"))
            }
        }
    }

    /**
     * Un id que nadie escribió no puede desaparecer: se enseña tal cual. Es un
     * fallo que esta app no debería poder provocar, y esconderlo detrás de
     * «algo salió mal» le quita a quien lo vea lo único que sirve.
     */
    @Test
    fun `un id desconocido se ve, no se traga`() {
        val frase = Textos.mensaje(Mensaje("algo_que_nadie_escribio"), Idioma.EN)
        assertTrue("debe enseñar el id: $frase", frase.contains("algo_que_nadie_escribio"))
    }

    @Test
    fun `el codigo del cuerpo manda sobre el estado HTTP`() {
        assertEquals("pool_no_encontrado", Api.idDeError(404, "pool_no_encontrado"))
        assertEquals("fuente_fallo", Api.idDeError(502, "fuente_fallo"))
    }

    /**
     * Sin `codigo` en el cuerpo. No es hipotético: un 502 del hosting mientras
     * reinicia, o un 429 de un intermediario, no son JSON de este proxy.
     */
    @Test
    fun `sin codigo se decide por el estado`() {
        assertEquals("demasiadas_peticiones", Api.idDeError(429, null))
        assertEquals("fuente_fallo", Api.idDeError(502, null))
        assertEquals("fuente_fallo", Api.idDeError(503, ""))
        assertEquals("proxy_dijo_que_no", Api.idDeError(404, null))
        assertEquals("proxy_dijo_que_no", Api.idDeError(418, "  "))
    }
}
