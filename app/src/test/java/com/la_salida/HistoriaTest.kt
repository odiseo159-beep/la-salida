package com.la_salida

import com.la_salida.datos.CambioDeHistoria
import com.la_salida.datos.Historia
import com.la_salida.datos.PuntoDeHistoria
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Las frases de la historia de un pool.
 *
 * Por que existe este archivo: la historia es lo UNICO que esta app sabe y la
 * API no, asi que la frase que la cuenta es la que no se puede permitir salir
 * con un hueco. Y hay dos trampas propias: un cambio puede venir con `share` o
 * con `salto` pero nunca con los dos, y un pool sin fotos no es un error —es el
 * estado normal de cualquier pool que no este en la semilla— asi que tiene que
 * decir como se empieza a tener historia, no disculparse.
 */
class HistoriaTest {

    private fun punto(horas: Double, reserva: Double?) = PuntoDeHistoria(
        haceHoras = horas,
        reservaUsd = reserva,
        precioUsd = 4.5,
        volumen24 = 259_136.0,
        shareVendedores24 = 0.48,
        top10 = 0.62,
    )

    private fun historia(
        cambios: Map<String, CambioDeHistoria>,
        razon: String? = null,
        desdeHoras: Double = 97.2,
    ) = Historia(
        razon = razon,
        cuantas = 5,
        desdeHoras = desdeHoras,
        puntos = listOf(punto(97.2, 4_245_708.0), punto(0.0, 1_996.0)),
        cambios = cambios,
    )

    private fun share(de: Double, a: Double) =
        CambioDeHistoria(de = de, a = a, share = (a - de) / de, salto = null)

    private fun salto(de: Double, a: Double) =
        CambioDeHistoria(de = de, a = a, share = null, salto = a - de)

    @Test
    fun `un pool sin fotos dice como se empieza a tener historia`() {
        for (idioma in Idioma.entries) {
            val t = Textos.historia(historia(emptyMap(), razon = "sin_fotos"), idioma)
            val todo = t.frases.joinToString(" ")
            assertTrue("$idioma no nombra la watchlist: $todo", todo.contains("watchlist"))
            assertFalse("$idioma deja un hueco: $todo", todo.contains("null"))
            assertTrue("$idioma no dice nada", todo.length > 40)
        }
    }

    /**
     * Tres razones, tres frases distintas. "Ponlo a vigilar" cuando nadie esta
     * fotografiando nada es mandar a la persona a firmar una watchlist para
     * nada: la accion que le ofreces no cambia su resultado.
     */
    @Test
    fun `el poller apagado no se confunde con un pool sin fotos`() {
        for (idioma in Idioma.entries) {
            val apagado = Textos.historia(historia(emptyMap(), razon = "poller_apagado"), idioma)
            val sinFotos = Textos.historia(historia(emptyMap(), razon = "sin_fotos"), idioma)
            assertTrue("$idioma dice lo mismo que sin_fotos", apagado.frases != sinFotos.frases)
            val todo = apagado.frases.joinToString(" ")
            assertFalse("$idioma manda a firmar para nada: $todo", todo.contains("watchlist"))
            assertFalse("$idioma deja un hueco: $todo", todo.contains("null"))
        }
    }

    /**
     * Una reserva que cayo el 99,95 % redondeaba a "cayo un 100,0 %" con $1.996
     * todavia dentro: una cifra falsa en la frase mas dramatica de la pantalla.
     */
    @Test
    fun `no dice cien por ciento de algo que no se fue del todo`() {
        val h = historia(mapOf("reservaUsd" to share(4_245_708.0, 1_996.0)))
        for (idioma in Idioma.entries) {
            val f = Textos.historia(h, idioma).frases.first()
            assertFalse("$idioma dice 100%: $f", f.contains("100.0%") || f.contains("100%"))
            assertTrue("$idioma no dice cuanto cayo: $f", f.contains("99.9%"))
        }
        // Y una caida entera si puede decir 100 %.
        val entera = historia(mapOf("reservaUsd" to share(1_000_000.0, 0.0)))
        assertTrue(Textos.historia(entera, Idioma.EN).frases.first().contains("100.0%"))
    }

    /**
     * `presion_de_venta` tambien dice "los vendedores son el X %", con otra
     * ventana. Las dos frases pueden compartir pantalla con numeros distintos,
     * asi que esta tiene que nombrar la suya.
     */
    @Test
    fun `la frase de vendedores nombra su ventana`() {
        val h = historia(mapOf("shareVendedores24" to salto(0.484, 0.716)))
        assertTrue(Textos.historia(h, Idioma.ES).frases.first().contains("24 horas"))
        assertTrue(Textos.historia(h, Idioma.EN).frases.first().contains("24 hours"))
    }

    @Test
    fun `una historia ilegible no se disfraza de pool sin fotos`() {
        val a = Textos.historia(historia(emptyMap(), razon = "sin_fotos"), Idioma.ES).frases
        val b = Textos.historia(historia(emptyMap(), razon = "historia_ilegible"), Idioma.ES).frases
        assertTrue("las dos razones dicen lo mismo", a != b)
    }

    @Test
    fun `la caida de la reserva trae el porcentaje y las dos cifras`() {
        val h = historia(mapOf("reservaUsd" to share(4_245_708.0, 1_996.0)))
        val es = Textos.historia(h, Idioma.ES).frases.first()
        assertTrue("ES no dice que cayo: $es", es.contains("cayó"))
        assertTrue("ES no trae el origen: $es", es.contains("$4.25M"))
        assertTrue("ES no trae el destino: $es", es.contains("$1996.06") || es.contains("$1.99k") || es.contains("$2.0k"))
        val en = Textos.historia(h, Idioma.EN).frases.first()
        assertTrue("EN no dice que cayo: $en", en.contains("fell"))
        assertFalse("EN dice que subio: $en", en.contains("rose"))
    }

    @Test
    fun `una reserva que sube no dice que cayo`() {
        val h = historia(mapOf("reservaUsd" to share(1_000_000.0, 1_500_000.0)))
        assertTrue(Textos.historia(h, Idioma.ES).frases.first().contains("subió"))
        assertTrue(Textos.historia(h, Idioma.EN).frases.first().contains("rose"))
    }

    /**
     * El salto de los vendedores se cuenta en PUNTOS, no en porcentaje de si
     * mismo: pasar del 48 % al 72 % es "del 48 % al 72 %", no "subio un 50 %".
     */
    @Test
    fun `los vendedores se cuentan de cuanto a cuanto`() {
        val h = historia(mapOf("shareVendedores24" to salto(0.484, 0.716)))
        for (idioma in Idioma.entries) {
            val f = Textos.historia(h, idioma).frases.first()
            assertTrue("$idioma no trae el origen: $f", f.contains("48.4%"))
            assertTrue("$idioma no trae el destino: $f", f.contains("71.6%"))
        }
    }

    @Test
    fun `la concentracion habla del suministro`() {
        val h = historia(mapOf("top10" to salto(0.62, 0.81)))
        assertTrue(Textos.historia(h, Idioma.ES).frases.first().contains("suministro"))
        assertTrue(Textos.historia(h, Idioma.EN).frases.first().contains("supply"))
    }

    /**
     * La defensa contra la pantalla llena de no-noticias: una reserva que se
     * movio un 0,3 % no merece una frase, y si NADA se movio hay que decirlo
     * en vez de dejar la seccion muda.
     */
    @Test
    fun `un cambio minimo no genera frase, y el silencio se dice`() {
        val h = historia(
            mapOf(
                "reservaUsd" to share(1_000_000.0, 1_003_000.0),
                "precioUsd" to share(4.5, 4.51),
                "shareVendedores24" to salto(0.48, 0.49),
            ),
        )
        for (idioma in Idioma.entries) {
            val t = Textos.historia(h, idioma)
            assertEquals("$idioma deberia tener una sola frase: ${t.frases}", 1, t.frases.size)
            val f = t.frases.first().lowercase()
            assertTrue("$idioma no dice que no se movio nada: $f",
                f.contains("nada se movió") || f.contains("nothing moved"))
        }
    }

    @Test
    fun `el orden pone la reserva y los vendedores antes del precio`() {
        val h = historia(
            mapOf(
                "precioUsd" to share(4.5, 1.0),
                "reservaUsd" to share(4_245_708.0, 1_996.0),
                "shareVendedores24" to salto(0.484, 0.716),
            ),
        )
        val frases = Textos.historia(h, Idioma.EN).frases
        assertEquals("deberian ser tres frases: $frases", 3, frases.size)
        assertTrue("la primera deberia ser la reserva: $frases", frases[0].contains("reserve"))
        assertTrue("la segunda deberian ser los vendedores: $frases", frases[1].contains("Sellers"))
        assertTrue("la ultima deberia ser el precio: $frases", frases[2].contains("price"))
    }

    @Test
    fun `el titulo dice desde cuando, y el presente se llama ahora`() {
        val es = Textos.historia(historia(mapOf("reservaUsd" to share(4e6, 1e6)), desdeHoras = 97.2), Idioma.ES)
        assertTrue("ES no dice desde cuando: ${es.titulo}", es.titulo.contains("4 días"))
        val en = Textos.historia(historia(mapOf("reservaUsd" to share(4e6, 1e6)), desdeHoras = 97.2), Idioma.EN)
        assertTrue("EN no dice desde cuando: ${en.titulo}", en.titulo.contains("4 days ago"))

        assertEquals("ahora", Textos.hacePequeno(0.0, Idioma.ES))
        assertEquals("now", Textos.hacePequeno(0.0, Idioma.EN))
        // Una foto reciente no es el presente: solo el pool en vivo dice "now".
        assertEquals("<1 min", Textos.hacePequeno(0.005, Idioma.EN))
        assertEquals("5 min", Textos.hacePequeno(0.09, Idioma.EN))
        assertEquals("40 min", Textos.hacePequeno(0.67, Idioma.EN))
        assertEquals("30 h", Textos.hacePequeno(29.8, Idioma.EN))
        assertEquals("4 d", Textos.hacePequeno(97.2, Idioma.EN))
    }

    /**
     * Un cambio que llega sin su numero —`share` nulo donde se espera `share`—
     * no debe inventar una frase. Pasa de verdad: el proxy manda null cuando
     * el origen es cero, para no serializar un NaN.
     */
    @Test
    fun `un cambio sin su numero no genera frase`() {
        val roto = CambioDeHistoria(de = 0.0, a = 1_000.0, share = null, salto = null)
        val t = Textos.historia(historia(mapOf("reservaUsd" to roto)), Idioma.EN)
        assertEquals("no deberia inventar nada: ${t.frases}", 1, t.frases.size)
        assertTrue("deberia caer al silencio: ${t.frases}", t.frases.first().contains("Nothing moved"))
    }
}
