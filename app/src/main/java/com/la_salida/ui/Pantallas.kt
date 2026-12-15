package com.la_salida.ui

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.la_salida.FUENTE_VIGILADOS
import com.la_salida.SalidaUiState
import com.la_salida.datos.Atribucion
import com.la_salida.datos.BilleteraSeeker
import com.la_salida.datos.VerificacionSeeker
import androidx.compose.ui.text.font.FontWeight
import com.la_salida.datos.EstadoVigilado
import com.la_salida.datos.Nivel
import com.la_salida.ui.theme.Accion
import com.la_salida.ui.theme.Alarma
import com.la_salida.ui.theme.Atencion
import com.la_salida.ui.theme.Borde
import com.la_salida.ui.theme.Mono
import com.la_salida.ui.theme.SuperficieAlta
import com.la_salida.ui.theme.Texto
import com.la_salida.ui.theme.TextoTenue

/** El margen lateral de toda la app. */
internal val MARGEN = 20.dp

// Un color por nivel. Tres, no un degradado: el nivel es una decisión, no una
// temperatura. Los valores viven en theme/Color.kt, con sus contrastes medidos.
internal fun colorDe(nivel: Nivel): Color = when (nivel) {
    Nivel.ALARMA -> Alarma
    Nivel.ATENCION -> Atencion
    Nivel.INFO -> TextoTenue
}

@Composable
fun PantallaSalida(
    estado: SalidaUiState,
    idioma: Idioma,
    onAbrirPool: (String) -> Unit,
    onCerrarPool: () -> Unit,
    onCambiarPosicion: (Double) -> Unit,
    onAlternarVigilado: (String) -> Unit,
    onAbrirToken: (String) -> Unit,
    onCambiarFuente: (String) -> Unit,
    modifier: Modifier = Modifier,
    seeker: BilleteraSeeker? = null,
    verificacion: VerificacionSeeker? = null,
    onSalirConSkr: () -> Unit = {},
) {
    // Abrir una lectura suelta el foco, y con el se va el teclado. Sin esto se
    // quedaba abierto tapando media respuesta, y "atras" cerraba el detalle
    // dejando el teclado puesto. Aqui y no en cada campo: tambien pasa al
    // escribir el monto y tocar un pool de la lista.
    val foco = LocalFocusManager.current
    val abrirPool: (String) -> Unit = { foco.clearFocus(); onAbrirPool(it) }
    val abrirToken: (String) -> Unit = { foco.clearFocus(); onAbrirToken(it) }

    // Lo pegado sobrevive a entrar y salir del detalle, que reemplaza la lista.
    var token by rememberSaveable { mutableStateOf("") }

    val es = idioma == Idioma.ES
    // La lista recuerda dónde ibas: volver del detalle te deja en la misma fila.
    val listaEstado = rememberLazyListState()

    // Lista y detalle se cruzan en vez de saltar: el detalle entra un poco desde la
    // derecha, y al volver la lista entra un poco desde la izquierda.
    AnimatedContent(
        targetState = estado.poolAbierto != null,
        transitionSpec = {
            val lado = if (targetState) 1 else -1
            (fadeIn(tween(240, delayMillis = 60)) +
                slideInHorizontally(tween(280, easing = FastOutSlowInEasing)) { lado * it / 12 }) togetherWith
                fadeOut(tween(120))
        },
        label = "lista-detalle",
    ) { abierto ->
        if (abierto) {
            // Con "Enter" de un teclado fisico, soltar el foco lo pasa al primer campo
            // de la pantalla —el monto— y el teclado se vuelve a abrir justo cuando
            // ese campo desaparece. Por eso se cierra otra vez, ya desde el detalle.
            val vista = LocalView.current
            val ventana = LocalActivity.current?.window
            LaunchedEffect(Unit) {
                ventana?.let {
                    WindowCompat.getInsetsController(it, vista).hide(WindowInsetsCompat.Type.ime())
                }
            }
            DetalleDelPool(estado, idioma, onCerrarPool, onAlternarVigilado, modifier)
        } else {
            LazyColumn(
                state = listaEstado,
                modifier = modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = MARGEN, end = MARGEN, top = 20.dp, bottom = 20.dp),
            ) {
                // La cabecera se va con el scroll: con la lista delante, lo que hace
                // falta son filas.
                item(key = "pregunta") { Pregunta(estado.posicionUsd, idioma, onCambiarPosicion) }
                item(key = "token") { CampoToken(token, { token = it }, idioma, abrirToken) }
                seeker?.let { s ->
                    item(key = "seeker") {
                        Box(Modifier.animateItem()) {
                            TarjetaSeeker(s, verificacion, idioma) { foco.clearFocus(); onSalirConSkr() }
                        }
                    }
                }
                item(key = "queMira") {
                    Text(
                        Textos.queMira(idioma),
                        style = MaterialTheme.typography.bodySmall,
                        color = TextoTenue,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                }
                estado.error?.let {
                    item(key = "error") { RenglonDeError(Textos.mensaje(it, idioma)) }
                }
                item(key = "fuentes") {
                    SelectorDeFuente(estado.fuente, idioma) { foco.clearFocus(); onCambiarFuente(it) }
                }

                if (estado.cargandoLista) {
                    item(key = "cargando") { Cargando() }
                    return@LazyColumn
                }
                if (estado.lista.isEmpty()) {
                    // Con un error arriba ya esta dicho por que no hay filas.
                    if (estado.error == null) item(key = "vacia") {
                        Text(
                            when {
                                // Una lista de vigilados vacía no es un fallo: es que
                                // todavía no has marcado nada. Mandar a buscar un
                                // problema que no existe sería peor que callar.
                                estado.fuente == FUENTE_VIGILADOS ->
                                    if (es) "No vigilas ningún pool. Abre uno, toca «Vigilar este pool» y firma la lista."
                                    else "You are not watching any pool. Open one, tap “Watch this pool” and sign the list."
                                else ->
                                    if (es) "No llegó ningún pool. Toca otra pestaña para volver a pedir."
                                    else "No pools came back. Tap another tab to ask again."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextoTenue,
                            modifier = Modifier.padding(vertical = 24.dp),
                        )
                    }
                    return@LazyColumn
                }

                items(estado.lista, key = { it.direccion }) { pool ->
                    Box(Modifier.animateItem()) {
                        FilaDePool(
                            pool = pool,
                            posicionUsd = estado.posicionUsd,
                            vigilado = estado.fuente != FUENTE_VIGILADOS && pool.direccion in estado.vigilados,
                            idioma = idioma,
                            onClick = { abrirPool(pool.direccion) },
                        )
                    }
                }
                item(key = "pie") {
                    Column(Modifier.padding(top = 20.dp)) {
                        // Si el proxy no tiene llave Analyst, decirlo y no fingir que la
                        // lectura está completa. En gris: el ámbar es para los pools.
                        if (estado.llaveAnalyst == false && estado.sinLlaveFalta.isNotEmpty()) {
                            Text(
                                if (es) "Sin llave Analyst no se leen los retiros de liquidez ni la concentración."
                                else "Without an Analyst key, liquidity removals and concentration are not read.",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextoTenue,
                            )
                        }
                        RenglonDeAtribucion(estado.atribucion)
                    }
                }
            }
        }
    }
}

/**
 * Lo que tu billetera tiene de Seeker: el Genesis Token y tus SKR.
 *
 * Solo aparece con la billetera conectada. Dice lo que encontró en mainnet y
 * nada más: sin Genesis Token no hay «verificado», y sin SKR no hay cifra.
 */
@Composable
private fun TarjetaSeeker(
    seeker: BilleteraSeeker,
    verificacion: VerificacionSeeker?,
    idioma: Idioma,
    onSalirConSkr: () -> Unit,
) {
    val es = idioma == Idioma.ES
    val (genesis, colorGenesis) = when {
        verificacion?.verificado == true ->
            (if (es) "✓ Seeker verificado: tiene Genesis Token y firmó con esta billetera."
            else "✓ Seeker verified: holds a Genesis Token and signed with this wallet.") to Texto
        verificacion?.razon == "genesis_ya_usado" ->
            (if (es) "Este Genesis Token ya verificó otra billetera."
            else "This Genesis Token already verified another wallet.") to Atencion
        seeker.tieneGenesis == true ->
            (if (es) "Tiene un Seeker Genesis Token. Firma tu lista para probar que es tuyo."
            else "Seeker Genesis Token found. Sign your watchlist to prove it is yours.") to Texto
        seeker.tieneGenesis == false ->
            (if (es) "Esta billetera no tiene Seeker Genesis Token."
            else "No Seeker Genesis Token in this wallet.") to TextoTenue
        else ->
            (if (es) "Mainnet no contestó: el Genesis Token no se revisó."
            else "Mainnet did not answer: the Genesis Token was not checked.") to TextoTenue
    }
    val saldo = seeker.skrSaldo
    Column(
        Modifier
            .padding(top = 16.dp)
            .fillMaxWidth()
            .background(SuperficieAlta, RoundedCornerShape(12.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text("SEEKER", style = MaterialTheme.typography.labelSmall.copy(fontFamily = Mono), color = TextoTenue)
        Text(genesis, style = MaterialTheme.typography.bodyMedium, color = colorGenesis)
        Text(
            when {
                saldo == null -> if (es) "No se pudo leer tu SKR." else "Could not read your SKR."
                saldo <= 0.0 -> if (es) "Esta billetera no tiene SKR." else "No SKR in this wallet."
                else -> (if (es) "Tus SKR: " else "Your SKR: ") + skr(saldo) +
                    (seeker.skrValorUsd?.let { " ≈ " + Textos.usdPublico(it) } ?: "")
            },
            // La cifra va en mono, como todas las cifras de la app; la frase sin
            // cifra, como texto.
            style = if (saldo != null && saldo > 0.0) MaterialTheme.typography.titleMedium.copy(fontFamily = Mono)
            else MaterialTheme.typography.bodyMedium,
            color = if (saldo != null && saldo > 0.0) Texto else TextoTenue,
        )
        TextButton(
            onClick = onSalirConSkr,
            contentPadding = PaddingValues(0.dp),
            modifier = Modifier.heightIn(min = 40.dp),
        ) {
            Text(
                if (saldo != null && saldo > 0.0) {
                    if (es) "¿Puedo salir con mis SKR? →" else "Can I get out with my SKR? →"
                } else {
                    if (es) "Ver la salida de SKR →" else "Read SKR’s exit →"
                },
                color = Texto,
                fontWeight = FontWeight.SemiBold,
            )
        }
        Text(
            if (es) "Leído en Solana mainnet. El precio sale del pool más profundo de SKR."
            else "Read on Solana mainnet. The price comes from SKR’s deepest pool.",
            style = MaterialTheme.typography.bodySmall,
            color = TextoTenue,
        )
    }
}

private fun skr(v: Double): String =
    java.text.NumberFormat.getNumberInstance(java.util.Locale.US).apply {
        maximumFractionDigits = if (v >= 100) 0 else 2
    }.format(v)

/**
 * La pregunta de la app, con el monto editable dentro de la frase.
 *
 * Antes eran dos cosas: un titulo que preguntaba y un campo aparte con su
 * rotulo. El monto es parte de la pregunta —la respuesta cambia con el—, asi que
 * se escribe donde se lee.
 */
@Composable
private fun Pregunta(posicionUsd: Double, idioma: Idioma, onCambiar: (Double) -> Unit) {
    var texto by rememberSaveable { mutableStateOf(Math.round(posicionUsd).toString()) }
    var enfocado by remember { mutableStateOf(false) }
    // El monto guardado llega despues del primer dibujo, desde la memoria del
    // telefono. Mientras se escribe manda lo escrito.
    LaunchedEffect(posicionUsd) {
        if (!enfocado) texto = Math.round(posicionUsd).toString()
    }
    val foco = LocalFocusManager.current
    val estilo = MaterialTheme.typography.displaySmall.copy(color = Texto)
    val rotulo = if (idioma == Idioma.ES) "Monto a sacar, en dólares" else "Amount to take out, in dollars"

    Column {
        Text(Textos.pregunta(idioma), style = estilo)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.width(IntrinsicSize.Min)) {
                Row(
                    Modifier.heightIn(min = 48.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("$", style = estilo)
                    BasicTextField(
                        value = texto,
                        onValueChange = { nuevo ->
                            // Nueve digitos caben en el ancho de un telefono.
                            texto = nuevo.filter { it.isDigit() }.trimStart('0').take(9)
                            texto.toDoubleOrNull()?.let { if (it > 0) onCambiar(it) }
                        },
                        textStyle = estilo,
                        singleLine = true,
                        cursorBrush = SolidColor(Accion),
                        visualTransformation = ConComas,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Number,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { foco.clearFocus() }),
                        modifier = Modifier
                            .width(IntrinsicSize.Min)
                            .onFocusChanged {
                                enfocado = it.isFocused
                                // Borrado y abandonado: vuelve el monto que sigue
                                // en uso, no un hueco con un signo de dolar.
                                if (!it.isFocused && texto.isEmpty()) {
                                    texto = Math.round(posicionUsd).toString()
                                }
                            }
                            .semantics { contentDescription = rotulo },
                    )
                }
                // La raya es lo que dice que esto se toca.
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(2.dp)
                        .background(if (enfocado) Accion else Borde),
                )
            }
            Text("?", style = estilo, modifier = Modifier.padding(start = 2.dp))
        }
    }
}

/**
 * Pegar un token. Hace falta aunque haya lista: quien prueba la app llega con un
 * token concreto en la cabeza, no con ganas de mirar lo que esté en tendencia.
 */
@Composable
private fun CampoToken(
    texto: String,
    onTexto: (String) -> Unit,
    idioma: Idioma,
    onAbrirToken: (String) -> Unit,
) {
    OutlinedTextField(
        value = texto,
        onValueChange = onTexto,
        placeholder = {
            Text(
                if (idioma == Idioma.ES) "Pega la dirección de un token" else "Paste a token address",
                style = MaterialTheme.typography.bodyMedium,
                color = TextoTenue,
            )
        },
        textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = Mono, color = Texto),
        singleLine = true,
        shape = RoundedCornerShape(8.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = Accion,
            unfocusedBorderColor = Borde,
            cursorColor = Accion,
        ),
        // La tecla de accion del teclado hace lo mismo que el boton.
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
        keyboardActions = KeyboardActions(onGo = { if (texto.isNotBlank()) onAbrirToken(texto) }),
        trailingIcon = if (texto.isBlank()) null else {
            {
                TextButton(onClick = { onAbrirToken(texto) }) {
                    Text(
                        if (idioma == Idioma.ES) "Ver" else "Check",
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
        },
        modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
    )
}

/** De dónde sale la lista: lo que se mueve hoy, lo que acaba de nacer, o lo tuyo. */
@Composable
private fun SelectorDeFuente(
    fuente: String,
    idioma: Idioma,
    onCambiarFuente: (String) -> Unit,
) {
    val es = idioma == Idioma.ES
    Column(Modifier.padding(top = 10.dp)) {
        Row(
            // Con la letra del sistema grande las tres no caben a lo ancho.
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(22.dp),
        ) {
            for ((clave, etiqueta) in listOf(
                "trending" to if (es) "En movimiento" else "Moving",
                "nuevos" to if (es) "Recién creados" else "Just created",
                // La tercera hace falta: un pool vigilado que deja de estar en
                // tendencia se quedaba sin fila en ninguna parte, y sin fila no
                // se podía ni mirar ni desmarcar.
                FUENTE_VIGILADOS to if (es) "Vigilados" else "Watched",
            )) {
                val elegida = fuente == clave
                Column(
                    Modifier
                        .width(IntrinsicSize.Max)
                        .selectable(
                            selected = elegida,
                            role = Role.Tab,
                            onClick = { onCambiarFuente(clave) },
                        ),
                ) {
                    Box(Modifier.height(46.dp), contentAlignment = Alignment.Center) {
                        Text(
                            etiqueta,
                            style = MaterialTheme.typography.titleSmall,
                            color = if (elegida) Texto else TextoTenue,
                            maxLines = 1,
                        )
                    }
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(2.dp)
                            .background(if (elegida) Accion else Color.Transparent),
                    )
                }
            }
        }
        HorizontalDivider(color = SuperficieAlta)
    }
}

/**
 * Una fila: el nombre y por que mirarlo a la izquierda, que parte del pool es tu
 * salida a la derecha. La cifra va siempre, tambien sin señales: es la respuesta
 * a la pregunta de arriba, fila por fila.
 */
@Composable
private fun FilaDePool(
    pool: EstadoVigilado,
    posicionUsd: Double,
    vigilado: Boolean,
    idioma: Idioma,
    onClick: () -> Unit,
) {
    val es = idioma == Idioma.ES
    // El hallazgo que manda, para poder decir en la fila POR QUÉ está en ese
    // nivel. Una lista de semáforos sin motivo obliga a abrir cada pool para
    // saber cuál mirar primero.
    val razon = pool.hallazgos.firstOrNull { it.nivel == pool.nivel && it.nivel != Nivel.INFO }
    Column(Modifier.clickable(role = Role.Button, onClick = onClick)) {
        Row(Modifier.padding(vertical = 13.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 14.dp)) {
                Text(
                    pool.nombre ?: pool.direccion.take(12),
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    buildString {
                        append(
                            razon?.let { Textos.enUnaLinea(it.id, idioma) }
                                ?: Textos.nivel(pool.nivel, idioma),
                        )
                        if (vigilado) append(if (es) " · vigilado" else " · watched")
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = colorDe(pool.nivel),
                )
            }
            pool.reservaUsd?.takeIf { it > 0 }?.let { reserva ->
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        Textos.cifra(posicionUsd / reserva),
                        style = MaterialTheme.typography.titleLarge.copy(fontFamily = Mono),
                        // Con el color de SU nivel, no el del pool: en una fila
                        // en alarma por otra cosa, la cifra no es la alarma.
                        color = pool.hallazgos.firstOrNull { it.id == "salida_vs_pool" }?.nivel
                            ?.takeIf { it != Nivel.INFO }?.let(::colorDe) ?: Texto,
                    )
                    Text(
                        "${if (es) "de" else "of"} ${Textos.usdPublico(reserva)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextoTenue,
                    )
                }
            }
        }
        HorizontalDivider(color = SuperficieAlta)
    }
}

@Composable
internal fun RenglonDeError(texto: String) {
    Text(
        texto,
        color = Alarma,
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.padding(top = 14.dp),
    )
}

/**
 * La atribucion que piden las reglas de uso de la marca de CoinGecko: en sus
 * palabras, con su enlace y pegada a los datos, no escondida en un "acerca de".
 * Por eso aparece tanto bajo la lista como bajo el detalle de un pool.
 *
 * El texto lo manda el proxy, que es el unico que sabe si los datos salieron de
 * CoinGecko o de la API publica de GeckoTerminal.
 */
@Composable
fun RenglonDeAtribucion(atribucion: Atribucion?, modifier: Modifier = Modifier) {
    if (atribucion == null) return
    val contexto = LocalContext.current
    Box(
        modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clickable(role = Role.Button) {
                runCatching {
                    contexto.startActivity(
                        Intent(Intent.ACTION_VIEW, Uri.parse(atribucion.enlace)),
                    )
                }
            },
        contentAlignment = Alignment.CenterStart,
    ) {
        Text(
            atribucion.texto,
            style = MaterialTheme.typography.labelMedium,
            color = TextoTenue,
        )
    }
}

@Composable
internal fun Cargando() {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 48.dp),
        horizontalArrangement = Arrangement.Center,
    ) { CircularProgressIndicator(color = Accion, trackColor = SuperficieAlta) }
}
