package com.la_salida

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.la_salida.aviso.Avisos
import com.la_salida.datos.Mensaje
import com.la_salida.ui.Idioma
import com.la_salida.ui.ARRANQUE_MINIMO_MS
import com.la_salida.ui.PantallaDeArranque
import com.la_salida.ui.PantallaSalida
import com.la_salida.ui.Textos
import com.la_salida.ui.theme.LaSalidaTheme
import com.solanamobile.seekerconnect.compose.SeekerConnectButton
import com.solanamobile.seekerconnect.compose.SeekerConnectDialogs

class MainActivity : ComponentActivity() {

    private val pedirNotificaciones =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* la pantalla lo refleja */ }

    // El mismo ViewModel que usa Compose: viewModel() dentro de setContent y
    // viewModels() aqui resuelven al mismo ViewModelStore, el de la Activity.
    // Hace falta tenerlo aqui para que onNewIntent pueda abrir el pool.
    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // La paleta es clara y fija. Sin decirlo, Android elige los iconos de la
        // hora y la bateria segun el tema del TELEFONO, y en modo oscuro saldrian
        // blancos sobre el fondo blanco.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )

        // El canal se crea aqui y no al notificar: crearlo desde un trabajo en
        // segundo plano funciona, pero la primera notificacion llegaria sin el
        // nombre ni la importancia que le pusimos.
        Avisos.prepararCanal(this, Idioma.delSistema())
        pedirPermisoDeNotificar()

        setContent {
            LaSalidaTheme {
                val billetera by viewModel.uiState.collectAsStateWithLifecycle()
                val salida by viewModel.salida.collectAsStateWithLifecycle()
                val idioma = remember { Idioma.delSistema() }

                LaunchedEffect(Unit) { viewModel.cargarVigiladosLocales() }

                // La pantalla de carga se queda lo que dura el logo y, si la red
                // tarda, hasta que llega la lista; nunca más de 4,5 s. Saveable:
                // girar el teléfono no la vuelve a mostrar.
                var arrancando by rememberSaveable { mutableStateOf(true) }
                val listaLista by rememberUpdatedState(salida.lista.isNotEmpty() || salida.error != null)
                LaunchedEffect(arrancando) {
                    if (!arrancando) return@LaunchedEffect
                    delay(ARRANQUE_MINIMO_MS)
                    var esperado = ARRANQUE_MINIMO_MS
                    while (!listaLista && esperado < 4_500L) { delay(100); esperado += 100 }
                    arrancando = false
                }

                // Con un pool abierto, el detalle reemplaza la lista en el
                // mismo sitio. Sin esto, el boton atras de Android cerraba la
                // APP en vez del detalle: el reflejo de cualquiera en Android,
                // y lo primero que hace quien instala el APK. Habilitado
                // tambien mientras la lectura carga, que es justo cuando mas
                // tienta apretar atras.
                BackHandler(enabled = salida.poolAbierto != null) { viewModel.cerrarPool() }

                Box(Modifier.fillMaxSize()) {
                Scaffold(
                    modifier = Modifier.fillMaxSize(),
                    bottomBar = {
                        // En la lista, siempre. En el detalle, solo con algo
                        // marcado: marcar un pool y no ver donde firmarlo deja
                        // el paso a medias.
                        if (salida.poolAbierto == null || salida.vigilados.isNotEmpty()) {
                            BarraDeBilletera(
                                idioma = idioma,
                                direccion = billetera.address,
                                ocupado = billetera.isLoading,
                                mensaje = billetera.message,
                                onConnect = { viewModel.connect(this@MainActivity) },
                                onFirmarWatchlist = {
                                    viewModel.firmarWatchlist(this@MainActivity)
                                },
                                cuantosVigilados = salida.vigilados.size,
                                firmando = salida.firmando,
                                onRevisarAhora = viewModel::revisarAhora,
                                onDisconnect = { viewModel.disconnect() },
                            )
                        }
                    },
                ) { innerPadding ->
                    Column(Modifier.padding(innerPadding)) {
                        PantallaSalida(
                            estado = salida,
                            idioma = idioma,
                            onAbrirPool = viewModel::abrirPool,
                            onCerrarPool = viewModel::cerrarPool,
                            onCambiarPosicion = viewModel::cambiarPosicion,
                            onAlternarVigilado = viewModel::alternarVigilado,
                            onAbrirToken = viewModel::abrirToken,
                            onCambiarFuente = { viewModel.cargarLista(it) },
                            seeker = billetera.seeker.takeIf { billetera.address != null },
                            verificacion = billetera.verificacion,
                            onSalirConSkr = viewModel::salirConMiSkr,
                        )
                    }
                }
                SeekerConnectDialogs(viewModel.dialogs)
                AnimatedVisibility(
                    visible = arrancando,
                    enter = fadeIn(tween(0)),
                    exit = fadeOut(tween(380)),
                ) { PantallaDeArranque() }
                }
            }
        }
    }

    /**
     * Cuando la notificacion se toca con la app YA abierta.
     *
     * La notificacion trae CLEAR_TOP y SINGLE_TOP, asi que una Activity que ya
     * esta viva no se crea de nuevo: el intent llega por aqui. Sin esto, tocar
     * el aviso con la app abierta no hacia nada —justo el camino de la demo:
     * "Revisar ahora", llega el aviso, se toca—.
     */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // setIntent para que lo que lea getIntent de aqui en adelante sea este.
        setIntent(intent)
        abrirPoolDeLaNotificacion(intent)
    }

    override fun onStart() {
        super.onStart()
        // El arranque en frio: el pool viene en el intent con el que nacio la
        // Activity. Se hace aqui y no en el LaunchedEffect para que los dos
        // caminos —frio y caliente— pasen por el mismo codigo.
        abrirPoolDeLaNotificacion(intent)
    }

    private fun abrirPoolDeLaNotificacion(intent: Intent?) {
        val pool = intent?.getStringExtra(Avisos.EXTRA_POOL) ?: return
        // Se quita para que girar la pantalla, o volver a la app, no lo reabra.
        intent.removeExtra(Avisos.EXTRA_POOL)
        viewModel.abrirPool(pool)
    }

    /**
     * Pide permiso para notificar, una vez.
     *
     * Antes de Android 13 no habia permiso que pedir. Desde Android 13, sin el,
     * la notificacion se construye y el sistema la descarta sin decir nada: es
     * la clase de fallo que no se ve hasta el dia de la demo.
     */
    private fun pedirPermisoDeNotificar() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val concedido = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (!concedido) pedirNotificaciones.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
}

/**
 * La billetera, abajo y al alcance del pulgar.
 *
 * Arriba le quitaba el sitio a la pregunta, y solo hace falta para una cosa:
 * firmar lo que vigilas. `SeekerConnectButton` viene de la libreria y se queda
 * con todo el ancho que le den, que aqui es lo que se quiere.
 */
@Composable
private fun BarraDeBilletera(
    idioma: Idioma,
    direccion: String?,
    ocupado: Boolean,
    mensaje: Mensaje?,
    cuantosVigilados: Int,
    firmando: Boolean,
    onConnect: () -> Unit,
    onFirmarWatchlist: () -> Unit,
    onRevisarAhora: () -> Unit,
    onDisconnect: () -> Unit,
) {
    val es = idioma == Idioma.ES
    Column(
        Modifier.background(MaterialTheme.colorScheme.background).navigationBarsPadding()
            .animateContentSize(tween(220)),
    ) {
        HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            mensaje?.let {
                Text(Textos.mensaje(it, idioma), style = MaterialTheme.typography.bodySmall)
            }
            when {
                direccion == null -> SeekerConnectButton(onClick = onConnect, enabled = !ocupado)
                // Sin pools marcados no hay nada que firmar: en vez de un botón
                // apagado, qué hacer para encenderlo.
                cuantosVigilados == 0 -> Text(
                    if (es) "Abre un pool y toca «Vigilar este pool» para armar tu lista."
                    else "Open a pool and tap “Watch this pool” to start your list.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                else -> Button(
                    onClick = onFirmarWatchlist,
                    enabled = !ocupado && !firmando,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) {
                    Text(
                        if (es) "Firmar mi lista ($cuantosVigilados)"
                        else "Sign my watchlist ($cuantosVigilados)",
                        style = MaterialTheme.typography.titleMedium,
                    )
                }
            }
            if (direccion != null || cuantosVigilados > 0) Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                if (direccion != null) TextButton(onClick = onDisconnect, enabled = !ocupado) {
                    Text(
                        "${direccion.take(4)}…${direccion.takeLast(4)} · " +
                            if (es) "desconectar" else "disconnect",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                // Visible siempre que haya algo vigilado, también sin billetera
                // conectada: la vigilancia ya está firmada y guardada, y poder
                // dispararla a mano es lo que hace que la alerta se pueda probar.
                // En tinta, no en el color de la marca: amarillo sobre blanco no se lee.
                if (cuantosVigilados > 0) TextButton(onClick = onRevisarAhora) {
                    Text(
                        if (es) "Revisar ahora" else "Check now",
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}
