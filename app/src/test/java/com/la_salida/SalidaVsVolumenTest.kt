package com.la_salida

import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Nivel
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * La frase de `salida_vs_volumen` en el telefono.
 *
 * Existe por una razon concreta: `verificar-claves.mjs` compara NOMBRES de
 * clave, no tipos. `porRitmo` es el unico booleano que manda el proxy, y de el
 * depende cual de las dos frases de detalle sale. Si llegara como texto en vez
 * de booleano, `== true` daria falso sin romper nada y un pool apagado diria
 * "movio $3.6k en 24 horas", que es mentira: los movio en 6.
 *
 * `datos` se arma aqui igual que en Api.kt, que usa `JSONObject.get()` y por
 * eso entrega el tipo nativo.
 */
class SalidaVsVolumenTest {

    private fun hallazgo(
        porRitmo: Any?,
        nivel: Nivel = Nivel.ALARMA,
        share: Double = 5.55,
        desdeQueAbrio: Any? = false,
        edadHoras: Any? = null,
    ) = Hallazgo(
        id = "salida_vs_volumen",
        nivel = nivel,
        valor = share,
        fuente = null,
        datos = mapOf(
            "posicionUsd" to 20000.0,
            "volumenDia" to 3600.0,
            "volumen24" to 2000000.0,
            "porRitmo" to porRitmo,
            "desdeQueAbrio" to desdeQueAbrio,
            "edadHoras" to edadHoras,
            "share" to share,
        ),
        evidencia = null,
    )

    /** Un pool de menos de un dia: el denominador es su vida entera. */
    private fun joven(nivel: Nivel = Nivel.ALARMA, share: Double = 5.55, horas: Double = 3.0) =
        hallazgo(false, nivel, share, desdeQueAbrio = true, edadHoras = horas)

    @Test
    fun `con ritmo reciente nombra las 6 horas y las 24, en los dos idiomas`() {
        for (idioma in Idioma.entries) {
            val d = Textos.de(hallazgo(true), idioma).detalle ?: ""
            assertTrue("$idioma no nombra las 6 horas: $d", d.contains("6 h") || d.contains("6 hours"))
            assertTrue("$idioma no nombra las 24: $d", d.contains("24"))
            assertTrue("$idioma no trae el dia real: $d", d.contains("3.6k"))
            assertFalse("$idioma deja un hueco: $d", d.contains("null"))
        }
    }

    @Test
    fun `sin ritmo reciente dice 24 horas y no menciona las 6`() {
        for (idioma in Idioma.entries) {
            val d = Textos.de(hallazgo(false), idioma).detalle ?: ""
            assertTrue("$idioma no dice 24: $d", d.contains("24"))
            assertFalse("$idioma menciona 6 horas sin motivo: $d", d.contains("6 h") || d.contains("6 hours"))
        }
    }

    /**
     * La defensa de verdad: si `porRitmo` dejara de ser booleano, la rama del
     * ritmo se apagaria en silencio. Este test obliga a que las dos frases sean
     * distintas, asi que un tipo equivocado se nota.
     */
    @Test
    fun `las dos frases de detalle no son la misma`() {
        for (idioma in Idioma.entries) {
            val conRitmo = Textos.de(hallazgo(true), idioma).detalle
            val sinRitmo = Textos.de(hallazgo(false), idioma).detalle
            assertTrue("$idioma: la rama de ritmo no cambia nada", conRitmo != sinRitmo)
        }
    }

    @Test
    fun `un porRitmo que llega como texto no se toma por verdadero`() {
        // Documenta el comportamiento, no lo bendice: si algun dia el proxy
        // mandara "true" entre comillas, esto falla y se ve.
        val d = Textos.de(hallazgo("true"), Idioma.EN).detalle ?: ""
        assertTrue("un string deberia caer a la rama de 24 h: $d", d.contains("moved"))
    }

    /**
     * Tres titulares, no tres niveles: por encima de 1 el titular es el mismo
     * en cualquier nivel, porque "mas de lo que mueve en un dia" ya lo dice
     * todo. Lo que tiene que variar es la CIFRA, y eso es lo que se prueba.
     */
    @Test
    fun `los tres titulares son distintos y ninguno deja huecos`() {
        val regimenes = listOf(
            Triple(0.05, Nivel.INFO, "hay espacio"),
            Triple(0.30, Nivel.ATENCION, "parte del dia"),
            Triple(5.55, Nivel.ALARMA, "mas que un dia"),
        )
        for (idioma in Idioma.entries) {
            val vistos = mutableSetOf<String>()
            for ((share, nivel, que) in regimenes) {
                val t = Textos.de(hallazgo(true, nivel, share), idioma).titular
                assertFalse("$que/$idioma deja un hueco: $t", t.contains("null"))
                assertTrue("$que/$idioma no dice nada: $t", t.isNotBlank())
                vistos += t
            }
            assertTrue("$idioma: los tres regimenes dicen lo mismo", vistos.size == 3)
        }
    }

    @Test
    fun `por encima de un dia el titular no depende del nivel`() {
        val a = Textos.de(hallazgo(true, Nivel.ATENCION, 5.55), Idioma.EN).titular
        val b = Textos.de(hallazgo(true, Nivel.ALARMA, 5.55), Idioma.EN).titular
        assertTrue("deberian coincidir: '$a' vs '$b'", a == b)
    }

    // ---------- pools de menos de un dia ----------

    /**
     * Lo que motiva toda la rama: con tres horas de datos no se tranquiliza a
     * nadie. `edad_del_pool` esta diciendo en la ficha de al lado que el pool
     * no tiene historia con la que compararlo; si esta dijera "hay espacio",
     * la misma pantalla se contradiria.
     */
    @Test
    fun `un pool joven en info no tranquiliza a nadie`() {
        for (idioma in Idioma.entries) {
            val t = Textos.de(joven(Nivel.INFO, 0.033), idioma).titular.lowercase()
            assertFalse("$idioma tranquiliza con datos de 3 horas: $t", t.contains("hay espacio"))
            assertFalse("$idioma tranquiliza con datos de 3 horas: $t", t.contains("there is room"))
        }
    }

    @Test
    fun `un pool joven habla de su vida entera, no de un dia`() {
        val es = Textos.de(joven(Nivel.ATENCION, 0.30), Idioma.ES)
        assertTrue("ES no dice lo que lleva movido: ${es.titular}", es.titular.contains("lleva movido"))
        assertTrue("ES no dice desde cuando: ${es.detalle}", (es.detalle ?: "").contains("desde que abrió hace"))
        val en = Textos.de(joven(Nivel.ATENCION, 0.30), Idioma.EN)
        assertTrue("EN no dice since it opened: ${en.titular}", en.titular.contains("since it opened"))
        assertFalse("EN sigue hablando de un dia: ${en.titular}", en.titular.contains("in a day"))
    }

    @Test
    fun `un pool joven dice cuantas horas lleva abierto, y en minutos si no llega a una`() {
        val horas = Textos.de(joven(Nivel.ALARMA, 0.80, 3.0), Idioma.EN).detalle ?: ""
        assertTrue("no dice las horas: $horas", horas.contains("3 hours"))
        val minutos = Textos.de(joven(Nivel.ALARMA, 0.80, 0.67), Idioma.EN).detalle ?: ""
        assertTrue("no cae a minutos: $minutos", minutos.contains("40 minutes"))
        assertFalse("deja un hueco: $minutos", minutos.contains("null"))
    }

    /**
     * Un pool de 70 minutos redondea a 1, y "1 hours ago" se leeria en dos
     * fichas a la vez, porque `edad_del_pool` usa el mismo ayudante.
     */
    @Test
    fun `una hora y un minuto van en singular, en los dos idiomas`() {
        val casos = mapOf(
            1.17 to ("1 hour" to "1 hora"),
            0.016 to ("1 minute" to "1 minuto"),
        )
        for ((horas, esperado) in casos) {
            val en = Textos.de(joven(Nivel.ALARMA, 0.80, horas), Idioma.EN).detalle ?: ""
            assertTrue("EN deberia ir en singular: $en", en.contains(esperado.first))
            assertFalse("EN pluraliza de mas: $en", en.contains(esperado.first + "s"))
            val es = Textos.de(joven(Nivel.ALARMA, 0.80, horas), Idioma.ES).detalle ?: ""
            assertTrue("ES deberia ir en singular: $es", es.contains(esperado.second))
            assertFalse("ES pluraliza de mas: $es", es.contains(esperado.second + "s"))
        }
    }

    /**
     * Los pools de `nuevos` llegan con dos minutos de vida; por debajo de
     * medio minuto el redondeo da 0 y "hace 0 minutos" se lee roto.
     */
    @Test
    fun `por debajo de medio minuto no dice cero minutos`() {
        val horas = 10.0 / 3600.0
        val en = Textos.de(joven(Nivel.ALARMA, 2.0, horas), Idioma.EN).detalle ?: ""
        assertTrue("EN deberia decir 'less than a minute': $en", en.contains("less than a minute"))
        assertFalse("EN dice cero: $en", en.contains("0 minute"))
        val es = Textos.de(joven(Nivel.ALARMA, 2.0, horas), Idioma.ES).detalle ?: ""
        assertTrue("ES deberia decir 'menos de un minuto': $es", es.contains("menos de un minuto"))
        assertFalse("ES dice cero: $es", es.contains("0 minuto"))
    }

    /**
     * Pool joven PERO medido por el ritmo de 6 h: ahi el denominador si es un
     * dia proyectado, asi que el titular sigue hablando de dia. Lo que cambia
     * es el otro numero, que no son "las ultimas 24" sino lo que el pool lleva
     * movido. Esta es la combinacion que mas facil se rompe al editar.
     */
    @Test
    fun `joven y por ritmo, titular de dia y detalle desde que abrio`() {
        val h = hallazgo(true, Nivel.ALARMA, 5.55, desdeQueAbrio = true, edadHoras = 20.0)
        val en = Textos.de(h, Idioma.EN)
        assertTrue("el titular deberia hablar de un dia: ${en.titular}", en.titular.contains("in a day"))
        val d = en.detalle ?: ""
        assertTrue("el detalle deberia decir desde cuando: $d", d.contains("since it opened 20 hours ago"))
        assertFalse("el detalle no deberia decir 'of the last 24': $d", d.contains("of the last 24"))
    }

    @Test
    fun `un desdeQueAbrio que llega como texto no se toma por verdadero`() {
        val h = hallazgo(false, Nivel.INFO, 0.033, desdeQueAbrio = "true", edadHoras = 3.0)
        val t = Textos.de(h, Idioma.EN).titular
        assertTrue("un string deberia caer a la rama del dia: $t", t.contains("a day's trading"))
    }
}
