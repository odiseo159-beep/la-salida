package com.la_salida

import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Nivel
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Nivel INFO quiere decir "sin alerta", no "parejos". Un pool real con 3
 * vendedores y 59 compradores salia en pantalla como "are even: 4.8% selling".
 */
class PresionDeVentaTest {

    private fun titular(corto: Double, i: Idioma, nivel: Nivel = Nivel.INFO) = Textos.de(
        Hallazgo(
            id = "presion_de_venta",
            nivel = nivel,
            valor = corto,
            fuente = null,
            datos = mapOf(
                "shareCorto" to corto,
                "shareLargo" to corto,
                "ventanaCorta" to "h6",
                "vendedoresCorto" to 3L,
                "compradoresCorto" to 59L,
            ),
            evidencia = null,
        ),
        i,
    ).titular

    @Test
    fun `con mayoria de compradores no dice parejos`() {
        assertEquals("Buyers outnumber sellers: 4.8% selling.", titular(3.0 / 62, Idioma.EN))
        assertTrue(titular(3.0 / 62, Idioma.ES).startsWith("Hay más compradores que vendedores"))
        assertFalse(titular(0.44, Idioma.EN).contains("even"))
    }

    @Test
    fun `parejos es la franja de 45 a 55`() {
        for (share in listOf(0.45, 0.50, 0.54)) {
            assertTrue(titular(share, Idioma.EN).contains("even"))
            assertTrue(titular(share, Idioma.ES).contains("parejos"))
        }
    }

    @Test
    fun `con mayoria de vendedores tampoco dice parejos`() {
        assertFalse(titular(0.57, Idioma.EN, Nivel.ATENCION).contains("even"))
    }
}
