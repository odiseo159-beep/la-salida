package com.la_salida

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.viewModelScope
import com.funkatronics.encoders.Base58
import com.solanamobile.seekerconnect.DappIdentity
import com.solanamobile.seekerconnect.SeekerConnect
import com.solanamobile.seekerconnect.SeekerConnectConfig
import com.solanamobile.seekerconnect.SeekerConnectException
import com.solanamobile.seekerconnect.android.MwaSeekerLink
import com.solanamobile.seekerconnect.android.SharedPreferencesAuthorizationCache
import com.solanamobile.seekerconnect.compose.SeekerConnectDialogState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.update
import com.la_salida.datos.Api
import com.la_salida.datos.LecturaDeSalida
import com.la_salida.datos.PoolSemilla
import kotlinx.coroutines.launch

data class WalletUiState(
    val address: String? = null,
    val isLoading: Boolean = false,
    val message: String? = null,
)

/** El estado de las lecturas de salida, aparte del estado de la billetera. */
data class SalidaUiState(
    val semilla: List<PoolSemilla> = emptyList(),
    val cargandoSemilla: Boolean = false,
    val poolAbierto: String? = null,
    val lectura: LecturaDeSalida? = null,
    val cargandoLectura: Boolean = false,
    val posicionUsd: Double = 1_000.0,
    val llaveAnalyst: Boolean? = null,
    val sinLlaveFalta: List<String> = emptyList(),
    val error: String? = null,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    val dialogs = SeekerConnectDialogState()

    // Replace with your app's own domain and host a Digital Asset Links file there so
    // wallets can verify your app identity: https://docs.solanamobile.com/android-native/using_mobile_wallet_adapter
    private val seekerConnect = SeekerConnect(
        SeekerConnectConfig(
            identity = DappIdentity("La Salida", "https://yourdapp.com", "favicon.ico"),
            chain = "solana:devnet",
        ),
        MwaSeekerLink(application),
        SharedPreferencesAuthorizationCache(application),
        dialogs,
    )

    private val _uiState = MutableStateFlow(WalletUiState())
    val uiState: StateFlow<WalletUiState> = _uiState.asStateFlow()

    private val api = Api()
    private val _salida = MutableStateFlow(SalidaUiState())
    val salida: StateFlow<SalidaUiState> = _salida.asStateFlow()

    init {
        seekerConnect.authorization
            .onEach { authorization -> _uiState.update { it.copy(address = authorization?.accounts?.first()?.address) } }
            .launchIn(viewModelScope)
        viewModelScope.launch { seekerConnect.restore() }
        cargarSemilla()
    }

    fun cargarSemilla() = viewModelScope.launch {
        _salida.update { it.copy(cargandoSemilla = true, error = null) }
        try {
            // La salud se consulta a la vez para poder decir, en la propia
            // pantalla, qué no se va a poder mirar y por qué.
            val (llave, falta) = runCatching { api.salud() }.getOrElse { true to emptyList() }
            _salida.update {
                it.copy(
                    semilla = api.semilla(),
                    cargandoSemilla = false,
                    llaveAnalyst = llave,
                    sinLlaveFalta = falta,
                )
            }
        } catch (e: Exception) {
            _salida.update {
                it.copy(cargandoSemilla = false, error = e.message ?: "No se pudo hablar con el proxy.")
            }
        }
    }

    fun abrirPool(poolAddress: String) = viewModelScope.launch {
        _salida.update {
            it.copy(poolAbierto = poolAddress, cargandoLectura = true, lectura = null, error = null)
        }
        try {
            val lectura = api.lecturaPorPool(poolAddress, _salida.value.posicionUsd)
            _salida.update { it.copy(lectura = lectura, cargandoLectura = false) }
        } catch (e: Exception) {
            _salida.update {
                it.copy(cargandoLectura = false, error = e.message ?: "No se pudo leer el pool.")
            }
        }
    }

    fun cerrarPool() {
        _salida.update { it.copy(poolAbierto = null, lectura = null, error = null) }
    }

    fun cambiarPosicion(usd: Double) {
        _salida.update { it.copy(posicionUsd = usd) }
        // Si hay un pool abierto, la lectura se recalcula con el nuevo tamaño:
        // el porcentaje del pool que representa tu salida depende de esto.
        _salida.value.poolAbierto?.let { abrirPool(it) }
    }

    fun connect(host: ComponentActivity) = host.lifecycleScope.launch {
        perform { seekerConnect.connect(host); null }
    }

    fun signMessage(host: ComponentActivity, message: String) = host.lifecycleScope.launch {
        perform {
            val address = checkNotNull(_uiState.value.address)
            val signature = seekerConnect.signMessages(host, listOf(address), listOf(message.encodeToByteArray())).single()
            "Signature: ${Base58.encodeToString(signature)}"
        }
    }

    fun disconnect() = viewModelScope.launch {
        perform { seekerConnect.disconnect(); null }
    }

    private suspend fun perform(action: suspend () -> String?) {
        _uiState.update { it.copy(isLoading = true, message = null) }
        try {
            val message = action()
            _uiState.update { it.copy(message = message) }
        } catch (e: SeekerConnectException) {
            _uiState.update { it.copy(message = "Failed: ${e.code}") }
        } finally {
            _uiState.update { it.copy(isLoading = false) }
        }
    }
}
