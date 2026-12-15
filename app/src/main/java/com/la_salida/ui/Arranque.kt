package com.la_salida.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.la_salida.ui.theme.Fondo
import com.la_salida.ui.theme.Marca
import com.la_salida.ui.theme.Texto
import com.la_salida.ui.theme.TextoTenue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay

/** Lo que dura la animación entera, de la nada al lema. Antes de esto no se quita. */
const val ARRANQUE_MINIMO_MS = 1_700L

/**
 * La pantalla de carga: el logo se arma igual que en el video.
 *
 * Primero el cuadro, después la barra, la pieza y por último la muesca amarilla
 * —la salida—; luego el nombre y el lema. Está dibujado con la misma geometría
 * que logo-kywo.svg (un lienzo de 100 × 100), así que no hace falta ningún
 * recurso ni librería. Mientras tanto, detrás, la lista ya se está pidiendo.
 */
@Composable
fun PantallaDeArranque(modifier: Modifier = Modifier) {
    val cuadro = remember { Animatable(0f) }
    val barra = remember { Animatable(0f) }
    val pieza = remember { Animatable(0f) }
    val muesca = remember { Animatable(0f) }
    val nombre = remember { Animatable(0f) }
    val lema = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        val suave = FastOutSlowInEasing
        listOf(
            async { cuadro.animateTo(1f, tween(380, easing = suave)) },
            async { delay(260); barra.animateTo(1f, tween(320, easing = suave)) },
            async { delay(480); pieza.animateTo(1f, tween(320, easing = suave)) },
            async { delay(720); muesca.animateTo(1f, tween(340, easing = suave)) },
            async { delay(980); nombre.animateTo(1f, tween(360, easing = suave)) },
            async { delay(1_180); lema.animateTo(1f, tween(360, easing = suave)) },
        ).awaitAll()
    }

    Box(
        modifier
            .fillMaxSize()
            .background(Fondo)
            .semantics { contentDescription = "KYWO" },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Canvas(Modifier.size(112.dp)) {
                logo(cuadro.value, barra.value, pieza.value, muesca.value)
            }
            Spacer(Modifier.height(22.dp))
            Text(
                "KYWO",
                color = Texto,
                fontSize = 44.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = (-1).sp,
                modifier = Modifier.graphicsLayer {
                    alpha = nombre.value
                    translationY = (1f - nombre.value) * 14.dp.toPx()
                },
            )
            Text(
                "Know your way out",
                color = TextoTenue,
                style = MaterialTheme.typography.bodyLarge,
                modifier = Modifier.graphicsLayer {
                    alpha = lema.value
                    translationY = (1f - lema.value) * 10.dp.toPx()
                },
            )
        }
    }
}

/** El logo en un lienzo de 100 × 100, escalado al tamaño del Canvas. */
private fun DrawScope.logo(cuadro: Float, barra: Float, pieza: Float, muesca: Float) {
    val k = size.minDimension / 100f
    val centro = Offset(size.width / 2f, size.height / 2f)
    fun p(x: Float, y: Float) = Offset(x * k, y * k)
    fun poligono(puntos: List<Offset>) = Path().apply {
        moveTo(puntos[0].x, puntos[0].y)
        for (i in 1 until puntos.size) lineTo(puntos[i].x, puntos[i].y)
        close()
    }

    // El cuadro crece desde un poco más chico; todo lo demás va encima, dentro.
    scale(0.82f + 0.18f * cuadro, pivot = centro) {
        drawRoundRect(
            color = Texto,
            size = Size(100f * k, 100f * k),
            cornerRadius = CornerRadius(22f * k),
            alpha = cuadro,
        )
        // La barra sube desde abajo.
        clipRect(top = (78f - 56f * barra) * k, bottom = 78f * k) {
            drawPath(poligono(listOf(p(25f, 22f), p(42f, 22f), p(42f, 78f), p(25f, 78f))), Fondo, alpha = barra)
        }
        // La pieza entra desde la derecha.
        translate(left = (1f - pieza) * 10f * k) {
            drawPath(
                poligono(listOf(p(51f, 22f), p(77f, 22f), p(51f, 50f), p(77f, 78f), p(51f, 78f))),
                Fondo,
                alpha = pieza,
            )
        }
        // La muesca amarilla, al final: la salida.
        translate(left = (1f - muesca) * 14f * k) {
            drawPath(poligono(listOf(p(77f, 22f), p(51f, 50f), p(77f, 78f))), Marca, alpha = muesca)
        }
    }
}
