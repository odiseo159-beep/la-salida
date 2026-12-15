package com.la_salida

import com.la_salida.aviso.Memoria
import com.la_salida.datos.EstadoVigilado
import com.la_salida.datos.Faltante
import com.la_salida.datos.HallazgoBreve
import com.la_salida.datos.Nivel
import com.la_salida.datos.RazonDeAviso
import com.la_salida.ui.AvisoDePool
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Cuándo avisa y cuándo se calla.
 *
 * Esto es lo que decide si el producto sirve o es ruido, y es la única parte de
 * la alerta que se puede comprobar sin un teléfono en la mano. Una notificación
 * que llega cada media hora diciendo lo mismo se deja de leer a la tercera vez,
 * así que los casos que importan más aquí son los que NO avisan.
 */
class AvisoTest {

    private fun estado(
        nivel: Nivel,
        vararg hallazgos: Pair<String, Nivel>,
        nombre: String = "ACR / SOL",
        faltantes: List<Faltante> = emptyList(),
    ) = EstadoVigilado(
        direccion = "Pool1111111111111111111111111111",
        nombre = nombre,
        nivel = nivel,
        hallazgos = hallazgos.map { HallazgoBreve(it.first, it.second) },
        faltantes = faltantes,
    )

    // ---------- cuándo avisar ----------

    @Test
    fun `la primera revision avisa si ya hay algo`() {
        val ahora = Memoria.aVisto(estado(Nivel.ATENCION, "se_apago" to Nivel.ATENCION))
        assertEquals(RazonDeAviso.PRIMERA_REVISION, Memoria.razonParaAvisar(null, ahora))
    }

    @Test
    fun `la primera revision se calla si no hay nada`() {
        val ahora = Memoria.aVisto(estado(Nivel.INFO, "edad_del_pool" to Nivel.INFO))
        assertNull(Memoria.razonParaAvisar(null, ahora))
    }

    @Test
    fun `una consulta que no respondio no hace avisar dos veces de lo mismo`() {
        val concentrado = estado(Nivel.ATENCION, "concentracion" to Nivel.ATENCION)
        val primera = Memoria.aVisto(concentrado)
        val sinRespuesta = Memoria.aVisto(
            estado(Nivel.INFO, faltantes = listOf(Faltante("concentracion", "no_respondio"))),
            primera,
        )
        assertNull(Memoria.razonParaAvisar(primera, sinRespuesta))
        assertNull(Memoria.razonParaAvisar(sinRespuesta, Memoria.aVisto(concentrado, sinRespuesta)))
    }

    @Test
    fun `si se miro y ya no esta, se olvida, y volver a verlo si avisa`() {
        val concentrado = estado(Nivel.ATENCION, "concentracion" to Nivel.ATENCION)
        val mejoro = Memoria.aVisto(
            estado(Nivel.INFO, "concentracion" to Nivel.INFO),
            Memoria.aVisto(concentrado),
        )
        assertEquals(
            RazonDeAviso.SUBIO_DE_NIVEL,
            Memoria.razonParaAvisar(mejoro, Memoria.aVisto(concentrado, mejoro)),
        )
    }

    @Test
    fun `avisa cuando sube de nivel`() {
        val antes = Memoria.aVisto(estado(Nivel.ATENCION, "se_apago" to Nivel.ATENCION))
        val ahora = Memoria.aVisto(estado(Nivel.ALARMA, "se_apago" to Nivel.ALARMA))
        assertEquals(RazonDeAviso.SUBIO_DE_NIVEL, Memoria.razonParaAvisar(antes, ahora))
    }

    @Test
    fun `avisa cuando aparece un hallazgo nuevo en el mismo nivel`() {
        val antes = Memoria.aVisto(estado(Nivel.ALARMA, "se_apago" to Nivel.ALARMA))
        val ahora = Memoria.aVisto(
            estado(
                Nivel.ALARMA,
                "se_apago" to Nivel.ALARMA,
                "liquidez_retirada" to Nivel.ALARMA,
            ),
        )
        assertEquals(RazonDeAviso.HALLAZGO_NUEVO, Memoria.razonParaAvisar(antes, ahora))
    }

    // ---------- cuándo callarse: lo que de verdad importa ----------

    @Test
    fun `no repite lo mismo`() {
        val mismo = estado(Nivel.ALARMA, "se_apago" to Nivel.ALARMA)
        val antes = Memoria.aVisto(mismo)
        val ahora = Memoria.aVisto(mismo)
        assertNull(Memoria.razonParaAvisar(antes, ahora))
    }

    @Test
    fun `no avisa cuando mejora`() {
        val antes = Memoria.aVisto(estado(Nivel.ALARMA, "se_apago" to Nivel.ALARMA))
        val ahora = Memoria.aVisto(estado(Nivel.INFO))
        assertNull(Memoria.razonParaAvisar(antes, ahora))
    }

    @Test
    fun `no avisa cuando desaparece un hallazgo`() {
        val antes = Memoria.aVisto(
            estado(
                Nivel.ATENCION,
                "se_apago" to Nivel.ATENCION,
                "presion_de_venta" to Nivel.ATENCION,
            ),
        )
        val ahora = Memoria.aVisto(estado(Nivel.ATENCION, "se_apago" to Nivel.ATENCION))
        assertNull(Memoria.razonParaAvisar(antes, ahora))
    }

    @Test
    fun `un hallazgo informativo que aparece no despierta a nadie`() {
        // "El pool tiene 218 días" aparece y desaparece según el redondeo.
        val antes = Memoria.aVisto(estado(Nivel.ATENCION, "se_apago" to Nivel.ATENCION))
        val ahora = Memoria.aVisto(
            estado(
                Nivel.ATENCION,
                "se_apago" to Nivel.ATENCION,
                "edad_del_pool" to Nivel.INFO,
                "tamano_pool" to Nivel.INFO,
            ),
        )
        assertNull(Memoria.razonParaAvisar(antes, ahora))
    }

    // ---------- el texto dice QUÉ pasó ----------

    @Test
    fun `el aviso de un pool nombra el pool y el hallazgo`() {
        val t = Textos.aviso(
            listOf(
                AvisoDePool(
                    nombre = "ACR / SOL",
                    nivel = Nivel.ALARMA,
                    razon = RazonDeAviso.SUBIO_DE_NIVEL,
                    nuevos = listOf("liquidez_retirada"),
                ),
            ),
            Idioma.ES,
        )
        assertTrue("el título debe nombrar el pool: ${t.titulo}", t.titulo.contains("ACR / SOL"))
        assertTrue("el cuerpo debe decir qué pasó: ${t.cuerpo}", t.cuerpo.contains("retiraron liquidez", ignoreCase = true))
        // Va después de un punto, así que empieza con mayúscula.
        assertTrue("tras el punto va mayúscula: ${t.cuerpo}", t.cuerpo.contains("Empeoró. Retiraron"))
    }

    @Test
    fun `en ingles no se cuela castellano`() {
        val t = Textos.aviso(
            listOf(
                AvisoDePool(
                    nombre = "ACR / SOL",
                    nivel = Nivel.ALARMA,
                    razon = RazonDeAviso.SUBIO_DE_NIVEL,
                    nuevos = listOf("se_apago"),
                ),
            ),
            Idioma.EN,
        )
        val todo = t.titulo + " " + t.cuerpo
        for (palabra in listOf("Alarma", "pool se apagó", "Empeoró", "más", "peor está")) {
            assertTrue("se coló castellano ($palabra) en: $todo", !todo.contains(palabra))
        }
        assertTrue("debe decir qué pasó: $todo", todo.contains("went quiet"))
    }

    @Test
    fun `varios pools se resumen en uno`() {
        val avisos = (1..4).map {
            AvisoDePool(
                nombre = "POOL$it",
                nivel = if (it == 1) Nivel.ALARMA else Nivel.ATENCION,
                razon = RazonDeAviso.SUBIO_DE_NIVEL,
                nuevos = listOf("se_apago"),
            )
        }
        val t = Textos.aviso(avisos, Idioma.ES)
        assertTrue("debe contar cuántos: ${t.titulo}", t.titulo.contains("4"))
        // El peor primero: es el que decide si abres la app ahora o después.
        assertTrue("debe nombrar el peor: ${t.cuerpo}", t.cuerpo.startsWith("POOL1"))
        assertTrue("debe contar el resto: ${t.cuerpo}", t.cuerpo.contains("2 más"))
    }
}
