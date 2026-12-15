package com.la_salida.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.la_salida.SalidaUiState
import com.la_salida.datos.Escala
import com.la_salida.datos.Evidencia
import com.la_salida.datos.Faltante
import com.la_salida.datos.Fuente
import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Historia
import com.la_salida.datos.Nivel
import com.la_salida.ui.theme.Accion
import com.la_salida.ui.theme.Borde
import com.la_salida.ui.theme.Fondo
import com.la_salida.ui.theme.Marca
import com.la_salida.ui.theme.SobreMarca
import com.la_salida.ui.theme.Mono
import com.la_salida.ui.theme.SobreAccion
import com.la_salida.ui.theme.SuperficieAlta
import com.la_salida.ui.theme.Texto
import com.la_salida.ui.theme.TextoTenue

/**
 * El detalle de un pool, en el orden en que se decide:
 * que es lo peor, cuanto del pool eres tu, por que se marco cada señal, que paso
 * antes, y que no se pudo mirar.
 */
@Composable
internal fun DetalleDelPool(
    estado: SalidaUiState,
    idioma: Idioma,
    onCerrar: () -> Unit,
    onAlternarVigilado: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val es = idioma == Idioma.ES
    val lectura = estado.lectura
    // Sin lectura, solo se sabe que es un pool si ya esta en la lista vigilada:
    // lo abierto tambien puede ser un token. Y hace falta ahi, porque un pool
    // vigilado que la fuente ya no devuelve tiene que poder dejar de vigilarse.
    val direccion = lectura?.pool?.direccion
        ?: estado.poolAbierto?.takeIf { it in estado.vigilados }
    Column(modifier.fillMaxSize()) {
        BarraDelPool(
            nombre = lectura?.let { it.pool.nombre ?: it.pool.direccion.take(12) },
            dex = lectura?.pool?.dex,
            vigilado = direccion?.let { it in estado.vigilados },
            idioma = idioma,
            onCerrar = onCerrar,
            onAlternar = { direccion?.let(onAlternarVigilado) },
        )
        estado.error?.let {
            Box(Modifier.padding(horizontal = MARGEN)) { RenglonDeError(Textos.mensaje(it, idioma)) }
        }
        if (estado.cargandoLectura) {
            Cargando()
            return@Column
        }
        if (lectura == null) return@Column

        val puerta = lectura.hallazgos.firstOrNull { it.id == "salida_vs_pool" && it.valor != null }
        val respuesta = Textos.respuesta(lectura.hallazgos, lectura.nivel, idioma)

        // La lectura entra suave cuando llega, en vez de aparecer de golpe tras la rueda.
        val aparece = remember(lectura) { Animatable(0f) }
        LaunchedEffect(lectura) { aparece.animateTo(1f, tween(320, easing = FastOutSlowInEasing)) }
        LazyColumn(
            modifier = Modifier.graphicsLayer {
                alpha = aparece.value
                translationY = (1f - aparece.value) * 12.dp.toPx()
            },
            contentPadding = PaddingValues(start = MARGEN, end = MARGEN, top = 8.dp, bottom = 24.dp),
        ) {
            item(key = "respuesta") {
                Column(Modifier.padding(bottom = 16.dp)) {
                    // El nivel va escrito y no solo en color.
                    if (lectura.nivel != Nivel.INFO) Text(
                        Textos.nivel(lectura.nivel, idioma),
                        style = MaterialTheme.typography.titleSmall,
                        color = colorDe(lectura.nivel),
                        modifier = Modifier.padding(bottom = 2.dp),
                    )
                    Text(
                        respuesta,
                        style = MaterialTheme.typography.headlineMedium,
                    )
                }
            }
            puerta?.let { h ->
                item(key = "puerta") {
                    Column {
                        Puerta(h, estado.posicionUsd, lectura.pool.reservaUsd, idioma)
                        Desplegable(h.fuente, h.evidencia, idioma) {
                            h.escala?.let { EscalaDeNivel(h, it, idioma) }
                        }
                        HorizontalDivider(color = SuperficieAlta)
                    }
                }
            }
            items(lectura.hallazgos.filter { it != puerta }, key = { it.id }) { h ->
                FilaHallazgo(h, respuesta, idioma)
            }
            item(key = "pista") {
                Text(
                    if (es) "Toca una señal para ver de dónde sale su cifra."
                    else "Tap a signal to see where its number comes from.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextoTenue,
                    modifier = Modifier.padding(top = 12.dp),
                )
            }
            // La historia va ANTES de "lo que no se pudo mirar": es lo unico que
            // esta app sabe y la API no, asi que no puede ir al final junto a
            // las disculpas.
            lectura.historia?.let { h ->
                item(key = "historia") { SeccionDeHistoria(h, idioma) }
            }
            if (lectura.faltantes.isNotEmpty()) {
                item(key = "faltantes") { SeccionDeFaltantes(lectura.faltantes, idioma) }
            }
            item(key = "atribucion") {
                RenglonDeAtribucion(lectura.atribucion, Modifier.padding(top = 16.dp))
            }
        }
    }
}

@Composable
private fun BarraDelPool(
    nombre: String?,
    dex: String?,
    vigilado: Boolean?,
    idioma: Idioma,
    onCerrar: () -> Unit,
    onAlternar: () -> Unit,
) {
    val es = idioma == Idioma.ES
    Row(
        Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(end = MARGEN),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier
                .weight(1f)
                .heightIn(min = 48.dp)
                .clickable(
                    role = Role.Button,
                    onClickLabel = if (es) "Volver a la lista" else "Back to the list",
                    onClick = onCerrar,
                )
                .padding(start = MARGEN, end = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("‹", style = MaterialTheme.typography.displaySmall, color = TextoTenue)
            Spacer(Modifier.width(12.dp))
            Column {
                Text(
                    nombre ?: if (es) "Volver" else "Back",
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                dex?.let {
                    Text(it, style = MaterialTheme.typography.labelSmall, color = TextoTenue)
                }
            }
        }
        // Vigilar se marca aqui: tambien a un pool que llego por una direccion
        // pegada a mano, que nunca tuvo fila en la lista.
        if (vigilado != null) Box(
            Modifier
                .clip(CircleShape)
                .background(if (vigilado) Marca else Fondo)
                .border(1.dp, if (vigilado) Marca else Texto, CircleShape)
                .toggleable(value = vigilado, role = Role.Checkbox, onValueChange = { onAlternar() })
                .heightIn(min = 48.dp)
                .padding(horizontal = 16.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                when {
                    vigilado -> if (es) "Vigilando" else "Watching"
                    else -> if (es) "Vigilar este pool" else "Watch this pool"
                },
                style = MaterialTheme.typography.labelLarge,
                color = if (vigilado) SobreMarca else Texto,
                maxLines = 1,
            )
        }
    }
}

private val ALTO_DE_LA_PUERTA = 232.dp

/**
 * Tu salida dibujada a escala dentro del pool.
 *
 * El bloque entero es la reserva y lo lleno eres tu. No hay exageracion: un 1 %
 * se ve como un 1 %, porque la respuesta es esa proporcion. Es el unico relleno
 * grande de la app, y su color es el del nivel de ESTE hallazgo, no el del pool.
 */
@Composable
private fun Puerta(h: Hallazgo, posicionUsd: Double, reservaUsd: Double?, idioma: Idioma) {
    val es = idioma == Idioma.ES
    val parte = h.valor ?: return
    val lleno = parte.toFloat().coerceIn(0f, 1f)
    // Sin señales, tu parte es amarilla: es la marca, lo tuyo. Con un nivel,
    // toma su color, y encima va blanco porque los dos son oscuros.
    val relleno = if (h.nivel == Nivel.INFO) Marca else colorDe(h.nivel)
    val sobreRelleno = if (h.nivel == Nivel.INFO) SobreMarca else SobreAccion

    // Sube una vez al abrir. Con las animaciones del sistema apagadas, Compose
    // la salta y aparece en su sitio. Guardado, para que no vuelva a subir cada
    // vez que la puerta sale y entra de la pantalla al deslizar.
    var subio by rememberSaveable(parte) { mutableStateOf(false) }
    val sube = remember(parte) { Animatable(if (subio) lleno else 0f) }
    LaunchedEffect(parte) {
        sube.animateTo(lleno, tween(650, easing = FastOutSlowInEasing))
        subio = true
    }

    val pool = Textos.usdPublico(reservaUsd)
    val tuyo = Textos.esTuMonto(posicionUsd, parte, idioma)
    val descripcion = if (es) "El ${Textos.cifra(parte)} del pool $tuyo. El pool tiene $pool."
    else "${Textos.cifra(parte)} of the pool $tuyo. The pool holds $pool."

    Box(
        Modifier
            .fillMaxWidth()
            .height(ALTO_DE_LA_PUERTA)
            .clip(RoundedCornerShape(topStart = 8.dp, topEnd = 8.dp))
            .background(SuperficieAlta)
            .clearAndSetSemantics { contentDescription = descripcion },
    ) {
        Box(
            Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                // Dos dp como piso: menos que eso no se distingue del borde.
                .height(maxOf(ALTO_DE_LA_PUERTA * sube.value, 2.dp))
                .background(relleno),
        )
        // El rotulo del pool va sobre lo vacio. Si tu salida llena el pool no
        // queda vacio, y entonces va encima del relleno.
        val rotulo = if (lleno > 0.84f) sobreRelleno else TextoTenue
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                if (es) "Todo el pool" else "The whole pool",
                style = MaterialTheme.typography.labelMedium,
                color = rotulo,
            )
            Text(pool, style = MaterialTheme.typography.labelMedium, color = rotulo)
        }
        // La cifra se apoya dentro del relleno cuando cabe, y si no, encima.
        val adentro = lleno >= 0.44f
        val tinta = if (adentro) sobreRelleno else Texto
        // En dp y no en sp: es un dibujo a escala, y con la letra del sistema al
        // doble se saldria del bloque. Quien usa lector oye la descripcion.
        val grande = with(LocalDensity.current) { 64.dp.toSp() }
        val mediana = with(LocalDensity.current) { 16.dp.toSp() }
        Column(
            Modifier
                .align(Alignment.BottomStart)
                .padding(
                    start = 16.dp,
                    bottom = if (adentro) 12.dp else ALTO_DE_LA_PUERTA * lleno + 12.dp,
                ),
        ) {
            Text(
                Textos.cifra(parte),
                style = MaterialTheme.typography.displaySmall.copy(
                    fontSize = grande,
                    lineHeight = grande,
                ),
                color = tinta,
                maxLines = 1,
            )
            Text(
                tuyo,
                style = MaterialTheme.typography.titleMedium.copy(
                    fontSize = mediana,
                    lineHeight = mediana * 1.3f,
                ),
                color = tinta,
                maxLines = 1,
            )
        }
    }
}

/** Un hallazgo: que se midio, cuanto dio, y donde cae eso entre los umbrales. */
@Composable
private fun FilaHallazgo(h: Hallazgo, respuesta: String, idioma: Idioma) {
    val texto = Textos.de(h, idioma)
    val esElTitular = texto.titular == respuesta
    val escala = h.escala
    val valor = h.valor
    Column {
        Desplegable(h.fuente, h.evidencia, idioma) {
            if (escala != null && valor != null) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        Textos.nombreDeHallazgo(h.id, idioma),
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f).padding(end = 12.dp),
                    )
                    Text(
                        Textos.cifra(valor),
                        style = MaterialTheme.typography.titleLarge.copy(fontFamily = Mono),
                        color = if (h.nivel == Nivel.INFO) Texto else colorDe(h.nivel),
                    )
                }
                // La frase completa, salvo que ya sea la frase grande de arriba.
                if (!esElTitular) Text(
                    texto.titular,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(top = 2.dp),
                )
                texto.detalle?.let {
                    Text(
                        it,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextoTenue,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Spacer(Modifier.height(10.dp))
                EscalaDeNivel(h, escala, idioma)
            } else Row {
                Box(
                    Modifier
                        .padding(top = 7.dp, end = 12.dp)
                        .size(8.dp)
                        .background(colorDe(h.nivel), CircleShape),
                )
                Column {
                    Text(
                        if (esElTitular) Textos.nombreDeHallazgo(h.id, idioma) else texto.titular,
                        style = MaterialTheme.typography.titleMedium,
                    )
                    texto.detalle?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall, color = TextoTenue)
                    }
                }
            }
        }
        HorizontalDivider(color = SuperficieAlta)
    }
}

/**
 * Lo que se toca para ver de donde sale la cifra.
 *
 * Un numero sin su origen no sirve para decidir si sales o no, pero el endpoint
 * escrito en cada fila ocupaba mas que la respuesta. Va a un toque. La
 * transaccion, cuando la hay, se queda a la vista: es la prueba, no la nota.
 */
@Composable
private fun Desplegable(
    fuente: Fuente?,
    evidencia: Evidencia?,
    idioma: Idioma,
    contenido: @Composable () -> Unit,
) {
    var abierto by rememberSaveable { mutableStateOf(false) }
    val es = idioma == Idioma.ES
    Column(
        Modifier
            .fillMaxWidth()
            .clickable(
                enabled = fuente != null,
                onClickLabel = when {
                    abierto -> if (es) "Ocultar la fuente" else "Hide the source"
                    else -> if (es) "Ver la fuente" else "Show the source"
                },
                onClick = { abierto = !abierto },
            )
            .padding(vertical = 14.dp),
    ) {
        contenido()
        evidencia?.let { ev ->
            Text(
                "tx ${ev.txHash.take(8)}…${ev.txHash.takeLast(8)}",
                style = MaterialTheme.typography.labelSmall.copy(fontFamily = Mono),
                color = TextoTenue,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
        // El endpoint y los campos exactos: con eso cualquiera puede ir a
        // comprobar la cifra.
        fuente?.let { f ->
            AnimatedVisibility(abierto) {
                Text(
                    (listOf(f.endpoint) + f.campos).joinToString("\n"),
                    style = MaterialTheme.typography.labelSmall.copy(fontFamily = Mono),
                    color = TextoTenue,
                    modifier = Modifier.padding(top = 10.dp),
                )
            }
        }
    }
}

/** Tres tramos iguales y una marca. El porque del reparto esta en Medida.kt. */
@Composable
private fun EscalaDeNivel(h: Hallazgo, escala: Escala, idioma: Idioma) {
    val donde = posicionEnEscala(h.valor ?: return, escala)
    val color = if (h.nivel == Nivel.INFO) Accion else colorDe(h.nivel)
    val (bajo, medio, alto) = Textos.tramos(h.id, escala.atencion, escala.alarma, idioma)
    val marca = 4.dp
    Column(
        Modifier.clearAndSetSemantics {
            contentDescription = "${Textos.nivel(h.nivel, idioma)}. $bajo, $medio, $alto"
        },
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth().height(20.dp)) {
            Row(
                Modifier.align(Alignment.Center).fillMaxWidth().height(8.dp).clip(CircleShape),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                repeat(3) { Box(Modifier.weight(1f).fillMaxHeight().background(SuperficieAlta)) }
            }
            // El borde del color del fondo la despega de la barra.
            Box(
                Modifier
                    .offset(x = (maxWidth - marca) * donde - 3.dp)
                    .size(width = marca + 6.dp, height = 20.dp)
                    .background(Fondo)
                    .padding(horizontal = 3.dp)
                    .background(color, RoundedCornerShape(2.dp)),
            )
        }
        Row(Modifier.padding(top = 4.dp)) {
            listOf(bajo, medio, alto).forEach {
                Text(
                    it,
                    style = MaterialTheme.typography.labelSmall,
                    color = TextoTenue,
                    modifier = Modifier.weight(1f).padding(end = 4.dp),
                )
            }
        }
    }
}

/**
 * La historia del pool: lo que el proxy fue anotando.
 *
 * Por que esta seccion existe y no es un adorno: la concentracion en las 10
 * mayores billeteras y la presion de venta NO tienen historia en ninguna API
 * —vienen con el valor de hoy y nada mas—. Si aqui se puede decir "la reserva
 * cayo un 99 %" es porque alguien lo anoto antes. Eso es lo unico que esta app
 * tiene y la fuente no.
 *
 * La grafica es la reserva, que es la serie que se lee de un golpe. Cada columna
 * es una foto, tan ancha como el tiempo que paso hasta la siguiente; la ultima
 * es el pool en vivo.
 */
@Composable
private fun SeccionDeHistoria(h: Historia, idioma: Idioma) {
    val t = Textos.historia(h, idioma)
    Column(Modifier.padding(top = 28.dp)) {
        Text(t.titulo, style = MaterialTheme.typography.titleLarge)
        t.frases.forEach { frase ->
            Text(
                frase,
                style = MaterialTheme.typography.bodyMedium,
                color = TextoTenue,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        val columnas = columnasDeReserva(h.puntos)
        if (columnas != null) {
            val puntos = h.puntos.filter { it.reservaUsd != null }
            // Muda para el lector de pantalla: las frases de arriba ya dicen lo
            // mismo con sus cifras.
            Column(Modifier.clearAndSetSemantics { }) {
                Text(
                    if (idioma == Idioma.ES) "La reserva del pool" else "The pool's reserve",
                    style = MaterialTheme.typography.labelMedium,
                    color = TextoTenue,
                    modifier = Modifier.padding(top = 16.dp, bottom = 8.dp),
                )
                Row(
                    Modifier.fillMaxWidth().height(88.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    columnas.forEachIndexed { i, c ->
                        val ancho = if (i == columnas.lastIndex) Modifier.width(8.dp)
                        else Modifier.weight(c.ancho.coerceAtLeast(0.008f))
                        Box(
                            ancho
                                // Un minimo visible: una reserva que se fue a cero
                                // tiene que VERSE como una raya, no desaparecer y
                                // parecer un dato que falta.
                                .height(maxOf(88.dp * c.alto, 2.dp))
                                .background(
                                    Accion,
                                    RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp),
                                ),
                        )
                    }
                }
                Row(
                    Modifier.fillMaxWidth().padding(top = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    for (p in listOf(puntos.first(), puntos.last())) Text(
                        "${Textos.cuando(p.haceHoras, idioma)}: ${Textos.usdPublico(p.reservaUsd)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextoTenue,
                    )
                }
            }
        }
    }
}

/**
 * Lo que no se pudo mirar, y por que. Los nombres arriba y la razon una vez: dos
 * cosas que faltan por lo mismo daban dos parrafos identicos.
 */
@Composable
private fun SeccionDeFaltantes(faltantes: List<Faltante>, idioma: Idioma) {
    Column(Modifier.padding(top = 28.dp)) {
        Text(
            if (idioma == Idioma.ES) "Lo que no se pudo mirar" else "What could not be checked",
            style = MaterialTheme.typography.titleLarge,
        )
        faltantes.groupBy { Textos.faltante(it.id, it.razon, idioma) }.forEach { (razon, cosas) ->
            cosas.forEach { f ->
                Text(
                    Textos.nombreDeHallazgo(f.id, idioma),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            Text(
                razon,
                style = MaterialTheme.typography.bodySmall,
                color = TextoTenue,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
}
