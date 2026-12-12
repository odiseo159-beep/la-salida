package com.la_salida.ui.theme

import androidx.compose.ui.graphics.Color

/**
 * La paleta de La Salida.
 *
 * Una sola idea la ordena: **el único color saturado en pantalla significa algo**. El marco
 * (fondo, tarjetas, bordes, texto) es neutro cálido y apagado, así que lo único que llama la
 * atención son los tres colores de nivel. Un botón que compita con una alarma es un botón que
 * miente.
 *
 * Es un esquema oscuro fijo, no `dynamicColor`. Con color dinámico la app toma los colores del
 * fondo de pantalla de quien la usa: la grabación de la demo y el teléfono del juez se verían
 * distintos, y los tres niveles competirían con un acento que cambia solo.
 *
 * Los contrastes de abajo están calculados (WCAG 2.1) contra el fondo y contra la tarjeta.
 * Todos pasan 4,5:1, que es el mínimo para texto normal.
 */

// --- Marco: neutro cálido, a propósito apagado --------------------------------------------

/** Fondo de la app. Casi negro, cálido para no chocar con el ámbar. */
val Fondo = Color(0xFF14110F)

/** Tarjetas y hojas, un paso por encima del fondo. */
val Superficie = Color(0xFF1E1A18)

/** Lo que tiene que separarse de una tarjeta: campos, filas marcadas. */
val SuperficieAlta = Color(0xFF2A2522)

/** Bordes y separadores. Es el gris que antes servía de texto en tema claro. */
val Borde = Color(0xFF4A4744)

/** Texto principal. 15,6:1 sobre el fondo. */
val Texto = Color(0xFFEDE8E4)

/** Texto secundario y etiquetas. 7,8:1 sobre la tarjeta. */
val TextoTenue = Color(0xFFB5ADA7)

/** Botones y controles. Piedra clara: visible, pero sin color propio. */
val Accion = Color(0xFFD8CFC8)

/** Lo que va encima de [Accion]. 10,8:1. */
val SobreAccion = Color(0xFF221E1B)

// --- Los tres niveles ---------------------------------------------------------------------
//
// Son los mismos tres de siempre, subidos de tono para que se lean sobre oscuro. Los valores
// originales (#B3261E, #8A6100, #4A4744) se eligieron contra un fondo claro y sobre #14110F
// se quedaban en 2,9:1, por debajo del mínimo legible.

/** Alarma. 7,8:1 sobre el fondo · 7,1:1 sobre la tarjeta. */
val Alarma = Color(0xFFEF8B80)

/** Atención. 9,8:1 sobre el fondo · 8,9:1 sobre la tarjeta. */
val Atencion = Color(0xFFE8B14C)

/** Info: no es una advertencia, es el resto. Mismo tono que el texto tenue. */
val Info = Color(0xFFB5ADA7)
