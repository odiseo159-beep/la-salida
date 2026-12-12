package com.la_salida.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

/**
 * Un esquema oscuro fijo. Ni claro, ni dinámico.
 *
 * `dynamicColor` venía encendido del template: en Android 12+ la app habría tomado los colores
 * del fondo de pantalla de cada teléfono. Para una app que dice "esto es una alarma y esto no",
 * dejar que el acento lo elija el fondo de pantalla es dejar que el significado lo elija el
 * fondo de pantalla. Y el APK del juez no se vería como el de la demo.
 *
 * Oscuro y nada más por la misma razón: un solo aspecto, el mismo en todos lados, con los tres
 * colores de nivel como lo único saturado en pantalla.
 */
private val EsquemaOscuro = darkColorScheme(
    primary = Accion,
    onPrimary = SobreAccion,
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
        colorScheme = EsquemaOscuro,
        typography = Typography,
        content = content,
    )
}
