package com.la_salida.ui.theme

import androidx.compose.ui.graphics.Color

/**
 * La paleta de KYWO: blanco y negro, con un amarillo de marca.
 *
 * Dos reglas la ordenan:
 *  - **El amarillo es la marca, nunca un nivel.** Pinta lo que es tuyo (tu parte del pool) y
 *    lo que puedes tocar (vigilar). No dice ni "cuidado" ni "todo bien".
 *  - **Los niveles tienen su propio color**: rojo para alarma y AZUL para atención. Atención
 *    era ámbar, y al lado de un botón amarillo un aviso se habría leído como decoración.
 *
 * Es un esquema fijo, no `dynamicColor`: con color dinámico la app toma los colores del fondo
 * de pantalla de cada teléfono, y la demo y el teléfono del juez se verían distintos.
 *
 * Contrastes (WCAG 2.1) sobre blanco. Todo el texto pasa 4,5:1.
 */

// --- Marco ----------------------------------------------------------------------------------

/** Fondo de la app. */
val Fondo = Color(0xFFFFFFFF)

/** Lo que se separa del fondo sin bordes: el campo de monto, filas marcadas. */
val Superficie = Color(0xFFF7F6F1)

/** Lo vacío de la puerta y de las barras. */
val SuperficieAlta = Color(0xFFECEAE3)

/** Bordes y separadores. */
val Borde = Color(0xFFD9D6CC)

/** Tinta. 17,9:1 sobre blanco. */
val Texto = Color(0xFF171715)

/** Texto secundario y etiquetas. 6,5:1 sobre blanco · 5,4:1 sobre [SuperficieAlta]. */
val TextoTenue = Color(0xFF5F5E57)

/** Controles: cursor, pestaña elegida, campo enfocado. La misma tinta. */
val Accion = Texto

/** Lo que va encima de [Accion]. */
val SobreAccion = Color(0xFFFFFFFF)

// --- La marca -------------------------------------------------------------------------------

/** Amarillo de marca. Solo como relleno: sobre blanco no alcanza para texto (1,6:1). */
val Marca = Color(0xFFF5C943)

/** Lo que va encima del amarillo. 11,6:1. */
val SobreMarca = Texto

// --- Los tres niveles -----------------------------------------------------------------------

/** Alarma. 5,9:1 sobre blanco. Lleva texto blanco encima (5,9:1). */
val Alarma = Color(0xFFB43A36)

/** Atención. Azul y no ámbar, para no confundirse con la marca. 5,6:1 sobre blanco. */
val Atencion = Color(0xFF2F68B7)

/** Sin señales: no es una advertencia, es el resto. */
val Info = TextoTenue
