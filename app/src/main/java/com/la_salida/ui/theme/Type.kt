package com.la_salida.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.la_salida.R

/**
 * Las dos letras de La Salida, las mismas del video: Archivo para lo que se lee
 * y JetBrains Mono para lo que se comprueba (cifras, endpoints, transacciones).
 *
 * Van empaquetadas y no descargadas. Las dos tienen licencia OFL, escrita en
 * los metadatos de cada archivo. Traen el alfabeto latino: el nombre de un token
 * en otro alfabeto cae solo a la letra del sistema.
 */
val Archivo = FontFamily(
    Font(R.font.archivo_regular, FontWeight.Normal),
    Font(R.font.archivo_semibold, FontWeight.SemiBold),
    Font(R.font.archivo_bold, FontWeight.Bold),
)

val Mono = FontFamily(Font(R.font.jetbrains_mono_regular, FontWeight.Normal))

private fun estilo(
    tamano: Int,
    linea: Int,
    peso: FontWeight = FontWeight.Normal,
    espaciado: Double = 0.0,
) = TextStyle(
    fontFamily = Archivo,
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
