package com.la_salida.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.la_salida.FUENTE_VIGILADOS
import com.la_salida.SalidaUiState
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import com.la_salida.datos.Atribucion
import com.la_salida.datos.Hallazgo
import com.la_salida.datos.Historia
import com.la_salida.datos.Nivel
import com.la_salida.datos.EstadoVigilado

// Un color por nivel. Tres, no un degradado: el nivel es una decisión, no una
// temperatura. Los valores viven en theme/Color.kt, con sus contrastes medidos.
private val ROJO = com.la_salida.ui.theme.Alarma
private val AMBAR = com.la_salida.ui.theme.Atencion
private val NEUTRO = com.la_salida.ui.theme.Info

private fun colorDe(nivel: Nivel): Color = when (nivel) {
    Nivel.ALARMA -> ROJO
    Nivel.ATENCION -> AMBAR
    Nivel.INFO -> NEUTRO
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
) {
    // Abrir una lectura suelta el foco, y con el se va el teclado. Sin esto se
    // quedaba abierto tapando media respuesta, y "atras" cerraba el detalle
    // dejando el teclado puesto. Aqui y no en cada campo: tambien pasa al
    // escribir el monto y tocar un pool de la lista.
    val foco = LocalFocusManager.current
    val abrirPool: (String) -> Unit = { foco.clearFocus(); onAbrirPool(it) }
    val abrirToken: (String) -> Unit = { foco.clearFocus(); onAbrirToken(it) }

    Column(modifier = modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        CampoPosicion(estado.posicionUsd, idioma, onCambiarPosicion)
        CampoToken(idioma, abrirToken)

        estado.error?.let {
            Spacer(Modifier.height(8.dp))
            // La frase se escribe aquí con el idioma del teléfono. El estado
            // solo trae el id: lo que el servidor diga, y en qué idioma lo
            // diga, no llega nunca a la pantalla.
            Text(
                Textos.mensaje(it, idioma),
                color = ROJO,
                style = MaterialTheme.typography.bodySmall,
            )
        }

        // Si el proxy no tiene llave Analyst, decirlo aquí y no fingir que la
        // lectura está completa.
        if (estado.llaveAnalyst == false && estado.sinLlaveFalta.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            Text(
                if (idioma == Idioma.ES)
                    "Sin llave Analyst: no se pueden mirar los retiros de liquidez ni la concentración."
                else
                    "No Analyst key: liquidity removals and concentration cannot be read.",
                color = AMBAR,
                style = MaterialTheme.typography.bodySmall,
            )
        }

        Spacer(Modifier.height(12.dp))

        when {
            estado.poolAbierto != null && estado.cargandoLectura -> Cargando()
            estado.poolAbierto != null ->
                DetalleDelPool(estado, idioma, onCerrarPool, onAlternarVigilado)
            estado.cargandoLista -> Cargando()
            else -> {
                // Solo en la lista, no en el detalle: ahi ya se esta mirando un
                // pool concreto y la linea estorbaria.
                Text(
                    Textos.queMira(idioma),
                    style = MaterialTheme.typography.bodySmall,
                    color = NEUTRO,
                )
                Spacer(Modifier.height(8.dp))
                SelectorDeFuente(estado.fuente, idioma, onCambiarFuente)
                ListaDePools(
                    pools = estado.lista,
                    vigilados = estado.vigilados,
                    idioma = idioma,
                    fuente = estado.fuente,
                    atribucion = estado.atribucion,
                    onAbrir = abrirPool,
                    onAlternarVigilado = onAlternarVigilado,
                )
            }
        }
    }
}

@Composable
private fun CampoPosicion(
    posicionUsd: Double,
    idioma: Idioma,
    onCambiar: (Double) -> Unit,
) {
    var texto by remember(posicionUsd) { mutableStateOf(posicionUsd.toInt().toString()) }
    OutlinedTextField(
        value = texto,
        onValueChange = { nuevo ->
            texto = nuevo.filter { it.isDigit() }.take(12)
            texto.toDoubleOrNull()?.let { if (it > 0) onCambiar(it) }
        },
        label = {
            Text(
                if (idioma == Idioma.ES) "¿Cuánto quieres sacar? (USD)"
                else "How much do you want out? (USD)",
            )
        },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun ListaDePools(
    pools: List<EstadoVigilado>,
    vigilados: List<String>,
    idioma: Idioma,
    fuente: String,
    atribucion: Atribucion?,
    onAbrir: (String) -> Unit,
    onAlternarVigilado: (String) -> Unit,
) {
    if (pools.isEmpty()) {
        Text(
            when {
                // Una lista de vigilados vacía no es un fallo: es que todavía no
                // has firmado nada. Decir "¿está corriendo el proxy?" aquí
                // mandaría a buscar un problema que no existe.
                fuente == FUENTE_VIGILADOS && idioma == Idioma.ES ->
                    "No has marcado ningún pool. Marca alguno en las otras pestañas y firma la watchlist."
                fuente == FUENTE_VIGILADOS ->
                    "You have not marked any pool. Mark some on the other tabs and sign the watchlist."
                idioma == Idioma.ES -> "No hay pools. ¿Está corriendo el proxy?"
                else -> "No pools. Is the proxy running?"
            },
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }
    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(pools, key = { it.direccion }) { pool ->
            val vigilado = vigilados.contains(pool.direccion)
            // El hallazgo que manda, para poder decir en la fila POR QUÉ está en
            // ese nivel. Una lista de semáforos sin motivo obliga a abrir cada
            // pool para saber cuál mirar primero.
            val razon = pool.hallazgos.firstOrNull { it.nivel == pool.nivel && it.nivel != Nivel.INFO }
            Card(
                onClick = { onAbrir(pool.direccion) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                elevation = CardDefaults.cardElevation(0.dp),
            ) {
                Row(
                    Modifier.padding(start = 14.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        color = colorDe(pool.nivel),
                        shape = RoundedCornerShape(2.dp),
                        modifier = Modifier.height(32.dp).width(4.dp),
                    ) { Text("") }
                    Column(Modifier.weight(1f).padding(start = 10.dp, top = 8.dp, bottom = 8.dp)) {
                        Text(
                            pool.nombre ?: pool.direccion.take(12),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium,
                        )
                        Text(
                            razon?.let { Textos.enUnaLinea(it.id, idioma) }
                                ?: Textos.nivel(pool.nivel, idioma),
                            style = MaterialTheme.typography.bodySmall,
                            color = if (pool.nivel == Nivel.INFO) NEUTRO else colorDe(pool.nivel),
                        )
                    }
                    Checkbox(
                        checked = vigilado,
                        onCheckedChange = { onAlternarVigilado(pool.direccion) },
                    )
                }
            }
        }

        item { RenglonDeAtribucion(atribucion) }
    }
}

/**
 * Pegar una dirección de token.
 *
 * Hace falta aunque haya lista: quien prueba la app llega con un token concreto
 * en la cabeza, no con ganas de mirar lo que esté en tendencia.
 */
@Composable
private fun CampoToken(idioma: Idioma, onAbrirToken: (String) -> Unit) {
    var texto by remember { mutableStateOf("") }
    OutlinedTextField(
        value = texto,
        onValueChange = { texto = it },
        label = {
            Text(
                if (idioma == Idioma.ES) "O pega la dirección de un token"
                else "Or paste a token address",
            )
        },
        singleLine = true,
        // La tecla de accion del teclado hace lo mismo que el boton.
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
        keyboardActions = KeyboardActions(onGo = { if (texto.isNotBlank()) onAbrirToken(texto) }),
        trailingIcon = {
            if (texto.isNotBlank()) {
                TextButton(onClick = { onAbrirToken(texto) }) {
                    Text(if (idioma == Idioma.ES) "Ver" else "Check")
                }
            }
        },
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
    )
}

/** De dónde sale la lista: lo que se mueve hoy, o lo que acaba de nacer. */
@Composable
private fun SelectorDeFuente(
    fuente: String,
    idioma: Idioma,
    onCambiarFuente: (String) -> Unit,
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        for ((clave, etiqueta) in listOf(
            "trending" to if (idioma == Idioma.ES) "En movimiento" else "Moving",
            "nuevos" to if (idioma == Idioma.ES) "Recién creados" else "Just created",
            // La tercera hace falta: un pool vigilado que deja de estar en
            // tendencia se quedaba sin fila en ninguna parte, y sin fila no se
            // podía ni mirar ni desmarcar.
            FUENTE_VIGILADOS to if (idioma == Idioma.ES) "Vigilados" else "Watched",
        )) {
            TextButton(onClick = { onCambiarFuente(clave) }) {
                Text(
                    etiqueta,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (fuente == clave) FontWeight.Bold else FontWeight.Normal,
                    color = if (fuente == clave) MaterialTheme.colorScheme.onSurface else NEUTRO,
                )
            }
        }
    }
}

@Composable
private fun DetalleDelPool(
    estado: SalidaUiState,
    idioma: Idioma,
    onCerrar: () -> Unit,
    onAlternarVigilado: (String) -> Unit,
) {
    val lectura = estado.lectura
    Column {
        TextButton(onClick = onCerrar) {
            Text(if (idioma == Idioma.ES) "‹ Volver" else "‹ Back")
        }
        if (estado.cargandoLectura || lectura == null) {
            Cargando()
            return@Column
        }

        Text(
            lectura.pool.nombre ?: lectura.pool.direccion.take(12),
            style = MaterialTheme.typography.headlineSmall,
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            Surface(
                color = colorDe(lectura.nivel),
                shape = RoundedCornerShape(4.dp),
            ) {
                Text(
                    // Oscuro sobre el color del nivel, no blanco: los tres niveles son ahora
                    // tonos claros (se leen sobre fondo oscuro) y blanco encima de ellos se
                    // queda en 2,4:1. Así son 6,8:1 o mejor.
                    Textos.nivel(lectura.nivel, idioma).uppercase(),
                    color = com.la_salida.ui.theme.SobreAccion,
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                )
            }
            lectura.pool.dex?.let {
                Text(
                    "  $it",
                    style = MaterialTheme.typography.bodySmall,
                    color = NEUTRO,
                )
            }
            Spacer(Modifier.weight(1f))
            // Marcar desde aquí, y no solo desde la lista: a un pool que llegó
            // por una dirección de token pegada a mano nunca se le vio una
            // casilla, así que no había forma de ponerlo a vigilar.
            Text(
                if (idioma == Idioma.ES) "Vigilar" else "Watch",
                style = MaterialTheme.typography.labelLarge,
                color = NEUTRO,
            )
            Checkbox(
                checked = estado.vigilados.contains(lectura.pool.direccion),
                onCheckedChange = { onAlternarVigilado(lectura.pool.direccion) },
            )
        }

        Spacer(Modifier.height(12.dp))

        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(lectura.hallazgos, key = { it.id }) { h -> FilaHallazgo(h, idioma) }

            // La historia va ANTES de "lo que no se pudo mirar": es lo unico
            // que esta app sabe y la API no, asi que no puede ir al final junto
            // a las disculpas.
            lectura.historia?.let { h -> item { SeccionDeHistoria(h, idioma) } }

            if (lectura.faltantes.isNotEmpty()) {
                item {
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    Text(
                        if (idioma == Idioma.ES) "Lo que no se pudo mirar"
                        else "What could not be checked",
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
                items(lectura.faltantes, key = { it.id }) { f ->
                    // El nombre arriba y la razon debajo: dos hallazgos que
                    // faltan por lo mismo daban dos lineas identicas.
                    Spacer(Modifier.height(4.dp))
                    Text(
                        Textos.nombreDeHallazgo(f.id, idioma),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text(
                        Textos.faltante(f.id, f.razon, idioma),
                        style = MaterialTheme.typography.bodySmall,
                        color = NEUTRO,
                    )
                }
            }

            item { RenglonDeAtribucion(lectura.atribucion) }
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
 * Las barras son la reserva, que es la serie que se lee de un golpe. El ultimo
 * punto no es una foto: es el pool en vivo, y por eso dice "ahora".
 */
@Composable
private fun SeccionDeHistoria(h: Historia, idioma: Idioma) {
    val t = Textos.historia(h, idioma)
    Column {
        HorizontalDivider(Modifier.padding(vertical = 8.dp))
        Text(t.titulo, style = MaterialTheme.typography.labelLarge)
        Spacer(Modifier.height(4.dp))
        t.frases.forEach { frase ->
            Text(frase, style = MaterialTheme.typography.bodySmall, color = NEUTRO)
        }

        val serie = h.puntos.mapNotNull { p -> p.reservaUsd?.let { p.haceHoras to it } }
        // Con un punto no hay barras que comparar, y una sola barra miente:
        // parece una tendencia.
        if (serie.size >= 2) {
            val tope = serie.maxOf { it.second }
            Spacer(Modifier.height(8.dp))
            serie.takeLast(6).forEach { (horas, valor) ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(vertical = 2.dp),
                ) {
                    Text(
                        Textos.hacePequeno(horas, idioma),
                        style = MaterialTheme.typography.labelSmall,
                        color = NEUTRO,
                        modifier = Modifier.width(52.dp),
                    )
                    Box(Modifier.weight(1f)) {
                        Box(
                            Modifier
                                // Un minimo visible: una reserva que se fue a
                                // cero tiene que VERSE como una raya, no
                                // desaparecer y parecer un dato que falta.
                                .fillMaxWidth(
                                    if (tope > 0) (valor / tope).toFloat().coerceIn(0.01f, 1f) else 0.01f
                                )
                                .height(10.dp)
                                .background(com.la_salida.ui.theme.Accion, RoundedCornerShape(2.dp)),
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(
                        Textos.usdPublico(valor),
                        style = MaterialTheme.typography.labelSmall,
                        color = NEUTRO,
                        modifier = Modifier.width(64.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun FilaHallazgo(h: Hallazgo, idioma: Idioma) {
    val texto = Textos.de(h, idioma)
    Column(Modifier.fillMaxWidth()) {
        Row {
            Surface(
                color = colorDe(h.nivel),
                shape = RoundedCornerShape(2.dp),
                modifier = Modifier.height(18.dp),
            ) { Text("  ", style = MaterialTheme.typography.labelSmall) }
            Spacer(Modifier.height(0.dp))
            Column(Modifier.padding(start = 8.dp)) {
                Text(texto.titular, style = MaterialTheme.typography.bodyLarge)
                texto.detalle?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = NEUTRO)
                }
                // La fuente se muestra siempre. Un número sin su origen no sirve
                // para decidir si sales o no. Va el endpoint y los campos
                // exactos: con eso cualquiera puede ir a comprobar la cifra.
                h.fuente?.let { f ->
                    Text(
                        buildString {
                            append(f.endpoint)
                            if (f.campos.isNotEmpty()) {
                                append("  ")
                                append(f.campos.joinToString(", "))
                            }
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = NEUTRO,
                        fontFamily = FontFamily.Monospace,
                    )
                }
                h.evidencia?.let { ev ->
                    Text(
                        "tx ${ev.txHash.take(8)}…${ev.txHash.takeLast(8)}",
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = NEUTRO,
                    )
                }
            }
        }
    }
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
    Text(
        atribucion.texto,
        style = MaterialTheme.typography.labelSmall,
        color = NEUTRO,
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 12.dp, bottom = 4.dp)
            .clickable {
                runCatching {
                    contexto.startActivity(
                        Intent(Intent.ACTION_VIEW, Uri.parse(atribucion.enlace)),
                    )
                }
            },
    )
}

@Composable
private fun Cargando() {
    Row(
        Modifier.fillMaxWidth().padding(24.dp),
        horizontalArrangement = Arrangement.Center,
    ) { CircularProgressIndicator() }
}
