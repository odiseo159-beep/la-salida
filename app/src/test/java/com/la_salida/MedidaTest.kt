package com.la_salida

import androidx.compose.ui.text.AnnotatedString
import com.la_salida.datos.Escala
import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Nivel
import com.la_salida.datos.PuntoDeHistoria
import com.la_salida.ui.ConComas
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import com.la_salida.ui.columnasDeReserva
import com.la_salida.ui.posicionEnEscala
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MedidaTest {
    private val pool = Escala(atencion = 0.02, alarma = 0.10)

    @Test
    fun `los umbrales caen en las rayas de la escala`() {
        assertEquals(0f, posicionEnEscala(0.0, pool), 0.001f)
        assertEquals(1f / 3, posicionEnEscala(0.02, pool), 0.001f)
        assertEquals(2f / 3, posicionEnEscala(0.10, pool), 0.001f)
        assertEquals(1f, posicionEnEscala(1.0, pool), 0.001f)
    }

    /** Lo que no puede pasar: pintar "alarma" y dibujar la marca en "atencion". */
    @Test
    fun `la marca cae siempre en el tramo de su nivel`() {
        for (e in listOf(pool, Escala(0.15, 0.50), Escala(0.55, 0.60), Escala(0.10, 0.25))) {
            var v = 0.0
            while (v < 3.0) {
                val p = posicionEnEscala(v, e)
                assertTrue("$v en $e -> $p", p in 0f..1f)
                when {
                    v < e.atencion -> assertTrue(p <= 1f / 3 + 1e-4f)
                    v < e.alarma -> assertTrue(p >= 1f / 3 - 1e-4f && p <= 2f / 3 + 1e-4f)
                    else -> assertTrue(p >= 2f / 3 - 1e-4f)
                }
                v += 0.007
            }
        }
    }

    private fun foto(hace: Double, reserva: Double?) = PuntoDeHistoria(
        haceHoras = hace,
        reservaUsd = reserva,
        precioUsd = null,
        volumen24 = null,
        shareVendedores24 = null,
        top10 = null,
    )

    @Test
    fun `cada columna es tan ancha como el tiempo que duro`() {
        val c = columnasDeReserva(listOf(foto(100.0, 4e6), foto(25.0, 1e6), foto(0.0, 2e3)))!!
        assertEquals(0.75f, c[0].ancho, 0.001f)
        assertEquals(0.25f, c[1].ancho, 0.001f)
        assertEquals(1f, c[0].alto, 0.001f)
        assertEquals(0.25f, c[1].alto, 0.001f)
    }

    @Test
    fun `sin cambio no hay grafica`() {
        assertNull(columnasDeReserva(listOf(foto(5.0, 100.0))))
        assertNull(columnasDeReserva(listOf(foto(5.0, 100.0), foto(0.0, 101.0))))
        assertNull(columnasDeReserva(listOf(foto(5.0, null), foto(0.0, 100.0))))
        assertNotNull(columnasDeReserva(listOf(foto(5.0, 100.0), foto(0.0, 50.0))))
    }

    @Test
    fun `las comas no mueven el cursor de sitio`() {
        for (largo in 0..9) {
            val t = ConComas.filter(AnnotatedString("123456789".take(largo)))
            assertEquals(Textos.agrupar("123456789".take(largo)), t.text.text)
            for (i in 0..largo) {
                val alla = t.offsetMapping.originalToTransformed(i)
                assertTrue(alla in 0..t.text.length)
                assertEquals("largo $largo, corte $i", i, t.offsetMapping.transformedToOriginal(alla))
            }
        }
        assertEquals("1,000", Textos.agrupar("1000"))
        assertEquals("$250", Textos.montoTuyo(250.0))
    }

    private fun h(id: String, nivel: Nivel) =
        Hallazgo(id = id, nivel = nivel, valor = null, fuente = null, datos = emptyMap(), evidencia = null)

    @Test
    fun `la frase grande no repite lo que dibuja la puerta`() {
        val varios = listOf(h("salida_vs_pool", Nivel.ALARMA), h("pool_inactivo", Nivel.ALARMA))
        assertEquals("pool_inactivo", Textos.principal(varios, Nivel.ALARMA)?.id)
        assertEquals("salida_vs_pool", Textos.principal(varios.take(1), Nivel.ALARMA)?.id)
        // Que sea nuevo no desplaza a que no quepas.
        val nuevo = listOf(h("salida_vs_pool", Nivel.ATENCION), h("edad_del_pool", Nivel.ATENCION))
        assertEquals("salida_vs_pool", Textos.principal(nuevo, Nivel.ATENCION)?.id)
        assertEquals("edad_del_pool", Textos.principal(nuevo.drop(1), Nivel.ATENCION)?.id)
        // Uno mas leve no le gana a la alarma solo por ser otro.
        val leve = listOf(h("salida_vs_pool", Nivel.ALARMA), h("edad_del_pool", Nivel.ATENCION))
        assertEquals("salida_vs_pool", Textos.principal(leve, Nivel.ALARMA)?.id)
    }

    @Test
    fun `sin alertas no promete nada`() {
        val solo = listOf(h("salida_vs_pool", Nivel.INFO))
        assertNull(Textos.principal(solo, Nivel.INFO))
        assertEquals("No signals in what we could read.", Textos.respuesta(solo, Nivel.INFO, Idioma.EN))
        assertEquals("Sin señales en lo que pudimos leer.", Textos.respuesta(solo, Nivel.INFO, Idioma.ES))
    }
}
