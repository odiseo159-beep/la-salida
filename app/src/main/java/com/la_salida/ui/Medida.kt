package com.la_salida.ui

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import com.la_salida.datos.Escala
import com.la_salida.datos.PuntoDeHistoria

/**
 * Donde cae un valor en la escala de tres tramos, de 0 a 1.
 *
 * Los tres tramos miden lo mismo en pantalla aunque no en numeros: con una regla
 * lineal, 2 % y 10 % quedan pegados al borde izquierdo y no se distingue "cabe"
 * de "alarma", que es lo unico que esta barra tiene que decir. Dentro de cada
 * tramo si es proporcional.
 */
fun posicionEnEscala(valor: Double, e: Escala): Float {
    val tercio = 1.0 / 3
    val p = when {
        valor <= 0 -> 0.0
        valor < e.atencion -> tercio * valor / e.atencion
        valor < e.alarma -> tercio + tercio * (valor - e.atencion) / (e.alarma - e.atencion)
        e.alarma >= 1 -> 1.0
        else -> 2 * tercio + tercio * ((valor - e.alarma) / (1 - e.alarma)).coerceAtMost(1.0)
    }
    return p.toFloat().coerceIn(0f, 1f)
}

/** Una foto en la grafica: cuanto habia, y que parte del tiempo duro. */
data class Columna(val alto: Float, val ancho: Float)

/**
 * La serie de reserva como columnas cuyo ancho es el tiempo hasta la foto
 * siguiente. Con columnas iguales, cinco fotos de una hora y una de tres dias
 * despues se verian como seis pasos iguales.
 *
 * Null si no hay nada que comparar: menos de dos puntos, o una reserva que no se
 * movio lo bastante como para contarlo. Un bloque plano no es una grafica.
 */
fun columnasDeReserva(puntos: List<PuntoDeHistoria>): List<Columna>? {
    val serie = puntos.mapNotNull { p -> p.reservaUsd?.let { p.haceHoras to it } }
    if (serie.size < 2) return null
    val tope = serie.maxOf { it.second }
    val fondo = serie.minOf { it.second }
    if (tope <= 0 || (tope - fondo) / tope < Textos.MINIMO_PARA_CONTARLO) return null
    val total = serie.first().first - serie.last().first
    if (total <= 0) return null
    return serie.mapIndexed { i, (horas, valor) ->
        val dura = if (i < serie.lastIndex) (horas - serie[i + 1].first) / total else 0.0
        Columna(alto = (valor / tope).toFloat(), ancho = dura.toFloat())
    }
}

/**
 * Enseña "2500" como "2,500" sin tocar lo que hay escrito. El cursor se traduce
 * contando cuantas comas quedan a su izquierda.
 */
object ConComas : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val largo = text.length
        val salida = Textos.agrupar(text.text)
        // Comas a la izquierda de un corte: las del total menos las de la derecha.
        fun comas(digitos: Int) = if (digitos <= 0) 0 else (digitos - 1) / 3
        val mapa = object : OffsetMapping {
            override fun originalToTransformed(offset: Int): Int =
                (offset + comas(largo) - comas(largo - offset)).coerceIn(0, salida.length)

            override fun transformedToOriginal(offset: Int): Int =
                salida.take(offset.coerceIn(0, salida.length)).count { it != ',' }
        }
        return TransformedText(AnnotatedString(salida), mapa)
    }
}
