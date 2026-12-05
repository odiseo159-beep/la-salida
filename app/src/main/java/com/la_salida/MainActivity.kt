package com.la_salida

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.la_salida.ui.Idioma
import com.la_salida.ui.PantallaSalida
import com.la_salida.ui.Textos
import com.la_salida.ui.theme.LaSalidaTheme
import com.solanamobile.seekerconnect.compose.SeekerConnectButton
import com.solanamobile.seekerconnect.compose.SeekerConnectDialogs

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            LaSalidaTheme {
                val viewModel: MainViewModel = viewModel()
                val billetera by viewModel.uiState.collectAsStateWithLifecycle()
                val salida by viewModel.salida.collectAsStateWithLifecycle()
                val idioma = remember { Idioma.delSistema() }

                Scaffold(modifier = Modifier.fillMaxSize()) { innerPadding ->
                    Column(Modifier.padding(innerPadding)) {
                        Encabezado(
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
                            onDisconnect = { viewModel.disconnect() },
                        )
                        PantallaSalida(
                            estado = salida,
                            idioma = idioma,
                            onAbrirPool = viewModel::abrirPool,
                            onCerrarPool = viewModel::cerrarPool,
                            onCambiarPosicion = viewModel::cambiarPosicion,
                            onAlternarVigilado = viewModel::alternarVigilado,
                        )
                    }
                }
                SeekerConnectDialogs(viewModel.dialogs)
            }
        }
    }
}

@Composable
private fun Encabezado(
    idioma: Idioma,
    direccion: String?,
    ocupado: Boolean,
    mensaje: String?,
    cuantosVigilados: Int,
    firmando: Boolean,
    onConnect: () -> Unit,
    onFirmarWatchlist: () -> Unit,
    onDisconnect: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(Textos.titulo(idioma), style = MaterialTheme.typography.headlineSmall)
            if (direccion == null) {
                SeekerConnectButton(onClick = onConnect, enabled = !ocupado)
            } else {
                TextButton(onClick = onDisconnect, enabled = !ocupado) {
                    Text("${direccion.take(4)}…${direccion.takeLast(4)}")
                }
            }
        }
        if (direccion != null) {
            TextButton(
                onClick = onFirmarWatchlist,
                // Sin pools marcados no hay nada que firmar: mejor deshabilitar
                // el botón que mandar a la billetera un mensaje vacío.
                enabled = !ocupado && !firmando && cuantosVigilados > 0,
            ) {
                Text(
                    if (idioma == Idioma.ES) "Firmar watchlist ($cuantosVigilados)"
                    else "Sign watchlist ($cuantosVigilados)",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
        mensaje?.let {
            Text(it, style = MaterialTheme.typography.bodySmall)
        }
    }
}
