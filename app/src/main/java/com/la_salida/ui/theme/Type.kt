package com.la_salida.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.la_salida.R

/**
 * Las dos letras: IBM Plex Sans para lo que se lee e IBM Plex Mono para lo que
 * se comprueba (cifras, transacciones). Las dos con licencia OFL, escrita en los
 * metadatos de cada archivo.
 *
 * Plex Sans va como archivo VARIABLE, tal como lo publica Google Fonts, y cada
 * peso se pide por su eje. No se cortó en pesos fijos a propósito: la licencia
 * reserva el nombre "Plex", y una versión recortada ya es una versión
 * modificada que no podría llamarse así.
 */
private fun plex(peso: Int) = Font(
    R.font.ibm_plex_sans,
    FontWeight(peso),
    variationSettings = FontVariation.Settings(FontVariation.weight(peso)),
)

val Sans = FontFamily(plex(400), plex(500), plex(600), plex(700))

val Mono = FontFamily(
    Font(R.font.ibm_plex_mono_regular, FontWeight.Normal),
    Font(R.font.ibm_plex_mono_medium, FontWeight.Medium),
    Font(R.font.ibm_plex_mono_semibold, FontWeight.SemiBold),
)

private fun estilo(
    tamano: Int,
    linea: Int,
    peso: FontWeight = FontWeight.Normal,
    espaciado: Double = 0.0,
) = TextStyle(
    fontFamily = Sans,
    fontWeight = peso,
    fontSize = tamano.sp,
    lineHeight = linea.sp,
    letterSpacing = espaciado.em,
)

val Typography = Typography(
    // La pregunta.
    displaySmall = estilo(32, 36, FontWeight.Bold, -0.02),
    // La respuesta.
    headlineMedium = estilo(26, 30, FontWeight.Bold, -0.02),
    headlineSmall = estilo(22, 26, FontWeight.Bold, -0.015),
    titleLarge = estilo(20, 25, FontWeight.SemiBold, -0.01),
    // El nombre de una fila o de una seccion.
    titleMedium = estilo(16, 21, FontWeight.SemiBold),
    titleSmall = estilo(14, 19, FontWeight.SemiBold),
    bodyLarge = estilo(16, 22),
    bodyMedium = estilo(15, 21),
    bodySmall = estilo(13, 18),
    labelLarge = estilo(14, 19, FontWeight.SemiBold),
    labelMedium = estilo(13, 17),
    labelSmall = estilo(12, 16),
)
