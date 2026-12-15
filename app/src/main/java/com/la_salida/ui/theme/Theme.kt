package com.la_salida.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

/**
 * Un esquema claro fijo. Ni oscuro, ni dinámico.
 *
 * `dynamicColor` venía encendido del template: en Android 12+ la app habría tomado los colores
 * del fondo de pantalla de cada teléfono. Para una app que dice "esto es una alarma y esto no",
 * dejar que el acento lo elija el fondo de pantalla es dejar que el significado lo elija el
 * fondo de pantalla. Y el APK del juez no se vería como el de la demo.
 *
 * Claro y nada más por la misma razón: un solo aspecto, el mismo en todos lados.
 */
private val Esquema = lightColorScheme(
    // El botón principal es amarillo con tinta negra: la marca es lo que se toca.
    primary = Marca,
    onPrimary = SobreMarca,
    secondary = TextoTenue,
    onSecondary = SobreAccion,
    tertiary = Atencion,
    onTertiary = SobreAccion,
    background = Fondo,
    onBackground = Texto,
    surface = Superficie,
    onSurface = Texto,
    surfaceVariant = SuperficieAlta,
    // Los contenedores de Material 3. Sin nombrarlos salen del esquema por
    // defecto, que es violeta: las tarjetas de la lista eran #36343B sobre un
    // fondo calido, un color que no esta en esta paleta.
    surfaceContainerLowest = Fondo,
    surfaceContainerLow = Superficie,
    surfaceContainer = Superficie,
    surfaceContainerHigh = SuperficieAlta,
    surfaceContainerHighest = SuperficieAlta,
    surfaceBright = SuperficieAlta,
    surfaceDim = Fondo,
    primaryContainer = SuperficieAlta,
    onPrimaryContainer = Texto,
    secondaryContainer = SuperficieAlta,
    onSecondaryContainer = Texto,
    onSurfaceVariant = TextoTenue,
    outline = Borde,
    outlineVariant = Borde,
    error = Alarma,
    onError = SobreAccion,
)

@Composable
fun LaSalidaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = Esquema,
        typography = Typography,
        content = content,
    )
}
