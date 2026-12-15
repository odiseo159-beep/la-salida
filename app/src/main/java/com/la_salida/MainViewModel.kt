package com.la_salida

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.withStarted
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
import com.la_salida.datos.Mensaje
import com.la_salida.aviso.Memoria
import com.la_salida.aviso.VigilanteWorker
import com.la_salida.datos.EstadoVigilado
import com.la_salida.datos.Salud
import com.la_salida.datos.Atribucion
import com.la_salida.datos.BilleteraSeeker
import com.la_salida.datos.SKR_MINT
import com.la_salida.datos.VerificacionSeeker
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Cuánto esperar tras la última tecla del monto antes de volver a pedir. */
private const val ESPERA_AL_ESCRIBIR = 600L

/** Largo de una firma ed25519, en bytes. */
private const val LARGO_FIRMA = 64

/** La billetera devolvió menos bytes de los que tiene una firma. */
class FirmaCortaException(val bytes: Int) :
    IllegalStateException("la billetera devolvio $bytes bytes, no $LARGO_FIRMA")

/** La fuente de lista que no viene del proxy, sino de lo que vigilas. */
const val FUENTE_VIGILADOS = "vigilados"

data class WalletUiState(
    val address: String? = null,
    val isLoading: Boolean = false,
    /** Un id, no una frase: la frase la escribe Textos.kt con el idioma. */
    val message: Mensaje? = null,
    /** SKR y Genesis Token en mainnet. null mientras carga o sin billetera. */
    val seeker: BilleteraSeeker? = null,
    /** Si la watchlist firmada probó el Genesis Token. null: todavía no firmó. */
    val verificacion: VerificacionSeeker? = null,
)

/** El estado de las lecturas de salida, aparte del estado de la billetera. */
data class SalidaUiState(
    /** Qué mirar hoy, con el nivel de cada pool. Se consulta en vivo. */
    val lista: List<EstadoVigilado> = emptyList(),
    val fuente: String = "trending",
    val cargandoLista: Boolean = false,
    val poolAbierto: String? = null,
    val lectura: LecturaDeSalida? = null,
    val cargandoLectura: Boolean = false,
    val posicionUsd: Double = 1_000.0,
    val llaveAnalyst: Boolean? = null,
    val sinLlaveFalta: List<String> = emptyList(),
    val vigilados: List<String> = emptyList(),
    /** A quién hay que atribuir los datos. La manda el proxy. */
    val atribucion: Atribucion? = null,
    val firmando: Boolean = false,
    /** Un id, no una frase: la frase la escribe Textos.kt con el idioma. */
    val error: Mensaje? = null,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    val dialogs = SeekerConnectDialogState()

    // Replace with your app's own domain and host a Digital Asset Links file there so
    // wallets can verify your app identity: https://docs.solanamobile.com/android-native/using_mobile_wallet_adapter
    private val seekerConnect = SeekerConnect(
        SeekerConnectConfig(
            // Esto es lo que la billetera le muestra a la persona cuando pide
            // permiso: tiene que ser una direccion real y nuestra, no el
            // marcador de posicion de la plantilla.
            identity = DappIdentity(
                "KYWO",
                "https://github.com/odiseo159-beep/la-salida",
                "favicon.ico",
            ),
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
            .onEach { authorization ->
                val direccion = authorization?.accounts?.first()?.address
                _uiState.update { it.copy(address = direccion, seeker = null, verificacion = null) }
                if (direccion != null) {
                    cargarWatchlist(direccion)
                    cargarSeeker(direccion)
                }
            }
            .launchIn(viewModelScope)
        viewModelScope.launch { seekerConnect.restore() }
        // El monto de la ultima vez, antes de pedir la lista y aunque no haya
        // nada vigilado: es lo primero que dice la pantalla, y los niveles de
        // la lista se calculan con el.
        _salida.update { it.copy(posicionUsd = Memoria(getApplication()).posicionUsd) }
        cargarLista()
    }

    /**
     * Los pools que ya estaban vigilados en este teléfono.
     *
     * Se lee de la memoria local y no del proxy: la watchlist firmada vive en
     * el servidor, pero quién la firmó en ESTE teléfono es cosa de aquí, y
     * así las casillas aparecen marcadas antes de conectar la billetera.
     */
    fun cargarVigiladosLocales() {
        val memoria = Memoria(getApplication())
        val pools = memoria.pools
        if (pools.isNotEmpty()) {
            _salida.update { it.copy(vigilados = pools, posicionUsd = memoria.posicionUsd) }
            // Si hay pools vigilados, el trabajo debe estar programado. Puede no
            // estarlo: el sistema cancela el trabajo si se borran los datos de
            // la app. KEEP hace que llamarlo de nuevo no reinicie el reloj.
            VigilanteWorker.programar(getApplication())
        }
    }

    /**
     * Carga qué mirar hoy.
     *
     * En vivo, no de la semilla: la semilla está congelada para que el poller
     * tenga historia, y a los dos días es una lista de pools que ya murieron.
     * La respuesta trae el nivel de cada pool, así que la lista ya discrimina
     * sin abrir nada.
     */
    fun cargarLista(fuente: String = _salida.value.fuente) = viewModelScope.launch {
        _salida.update { it.copy(cargandoLista = true, fuente = fuente, error = null) }
        try {
            // La salud se consulta a la vez para poder decir, en la propia
            // pantalla, qué no se va a poder mirar y por qué.
            val salud = runCatching { api.salud() }
                .getOrElse { Salud(llaveAnalyst = true, falta = emptyList(), atribucion = null) }
            val posicion = _salida.value.posicionUsd
            val (pools, atribucion) = if (fuente == FUENTE_VIGILADOS) {
                // Los que vigilas, por dirección. Hace falta esta fuente porque
                // un pool vigilado que deja de estar en tendencia se quedaba sin
                // fila en ninguna parte: no se podía ni mirar ni desmarcar.
                //
                // Se usa lo MARCADO y no lo firmado: si marcas tres pools y
                // vienes a esta pestaña antes de firmar, quieres ver esos tres.
                // Lo firmado es lo que usa la revisión en segundo plano, que es
                // otra cosa.
                api.vigilancia(_salida.value.vigilados, posicion) to salud.atribucion
            } else {
                api.lista(fuente, posicion)
            }
            _salida.update {
                it.copy(
                    lista = pools,
                    cargandoLista = false,
                    llaveAnalyst = salud.llaveAnalyst,
                    sinLlaveFalta = salud.falta,
                    atribucion = atribucion ?: salud.atribucion,
                )
            }
        } catch (e: Exception) {
            _salida.update { it.copy(cargandoLista = false, error = aMensaje(e)) }
        }
    }

    /**
     * Lee la salida de un token pegado a mano.
     *
     * Hace falta aunque haya lista: quien prueba la app llega con un token
     * concreto en la cabeza, no con ganas de mirar lo que esté en tendencia.
     * El proxy elige el pool más profundo del token, que es por donde saldrías
     * de verdad.
     */
    fun abrirToken(token: String) = viewModelScope.launch {
        val limpio = token.trim()
        if (limpio.length < 32) {
            _salida.update { it.copy(error = Mensaje("token_corto")) }
            return@launch
        }
        saltarRecalculo()
        _salida.update {
            it.copy(poolAbierto = limpio, cargandoLectura = true, lectura = null, error = null)
        }
        try {
            val lectura = api.lecturaPorToken(limpio, _salida.value.posicionUsd)
            // El pool abierto pasa a ser el que el proxy eligió, no el token:
            // así marcarlo para vigilar guarda el pool, que es lo que se vigila.
            _salida.update {
                it.copy(
                    lectura = lectura,
                    poolAbierto = lectura.pool.direccion,
                    cargandoLectura = false,
                )
            }
        } catch (e: Exception) {
            _salida.update {
                it.copy(
                    cargandoLectura = false,
                    poolAbierto = null,
                    error = aMensaje(e),
                )
            }
        }
    }

    fun abrirPool(poolAddress: String) = viewModelScope.launch {
        saltarRecalculo()
        _salida.update {
            it.copy(poolAbierto = poolAddress, cargandoLectura = true, lectura = null, error = null)
        }
        try {
            val lectura = api.lecturaPorPool(poolAddress, _salida.value.posicionUsd)
            _salida.update { it.copy(lectura = lectura, cargandoLectura = false) }
        } catch (e: Exception) {
            _salida.update {
                it.copy(cargandoLectura = false, error = aMensaje(e))
            }
        }
    }

    fun cerrarPool() {
        _salida.update { it.copy(poolAbierto = null, lectura = null, error = null) }
        if (listaVieja) {
            listaVieja = false
            cargarLista()
        }
    }

    /**
     * Marca o desmarca un pool para vigilar. Todavía sin firmar.
     *
     * Desmarcar cambia la lista local al instante, pero la vigilancia de verdad
     * no cambia hasta que se firma: el proxy solo guarda listas firmadas, y una
     * app que dijera "ya no lo vigilo" sin que el servidor lo sepa estaría
     * mintiendo. Por eso el botón de firmar vuelve a habilitarse al tocar esto.
     */
    fun alternarVigilado(poolAddress: String) {
        _salida.update { estado ->
            val ya = estado.vigilados.contains(poolAddress)
            estado.copy(
                vigilados = if (ya) estado.vigilados - poolAddress
                else estado.vigilados + poolAddress,
            )
        }
    }

    /**
     * Firma la watchlist y la registra en el proxy.
     *
     * Este es el paso de firma que SÍ tiene que funcionar: no mueve fondos, así
     * que funciona aunque la billetera esté vacía, que es el caso de quien
     * pruebe la app por primera vez.
     */
    fun firmarWatchlist(host: ComponentActivity) = host.lifecycleScope.launch {
        val direccion = _uiState.value.address
        val pools = _salida.value.vigilados
        if (direccion == null || pools.isEmpty()) {
            _salida.update { it.copy(error = Mensaje("sin_billetera_o_pools")) }
            return@launch
        }
        _salida.update { it.copy(firmando = true, error = null) }
        try {
            // El mensaje lo arma el servidor, no la app.
            val (fecha, mensaje) = api.mensajeDeWatchlist(direccion, pools)
            // Mobile Wallet Adapter no devuelve la firma sola: devuelve el
            // mensaje con la firma pegada al final (mensaje || firma, 64 bytes
            // por cada direccion que firmo). Hay que recortarla.
            val firmado = seekerConnect
                .signMessages(host, listOf(direccion), listOf(mensaje.encodeToByteArray()))
                .single()
            if (firmado.size < LARGO_FIRMA) {
                // Con su propio id: es lo único que distingue "la billetera
                // contestó algo raro" de "el proxy dijo que no".
                throw FirmaCortaException(firmado.size)
            }
            val firma = firmado.copyOfRange(firmado.size - LARGO_FIRMA, firmado.size)
            // La billetera entrega la firma mientras ella sigue al frente, y
            // Android le corta la red a una app en segundo plano: el envío
            // fallaba con UnknownHostException. Se espera a volver al frente
            // y, si la red todavía no responde, se reintenta.
            host.lifecycle.withStarted {}
            val (guardados, verificacion) = conReintentos {
                api.guardarWatchlist(
                    direccion = direccion,
                    pools = pools,
                    fecha = fecha,
                    firmaBase58 = Base58.encodeToString(firma),
                )
            }
            // Firmar es lo que enciende la vigilancia. Antes de esto no hay
            // nada que revisar en segundo plano; despues de esto la app ya
            // puede avisarte sin que la abras, que es para lo que existe.
            val memoria = Memoria(getApplication())
            memoria.pools = guardados
            memoria.posicionUsd = _salida.value.posicionUsd
            // Lo visto se olvida a proposito: la watchlist cambio, asi que la
            // proxima revision cuenta como la primera y te dice como estan hoy
            // los pools que acabas de marcar.
            memoria.olvidar()
            VigilanteWorker.programar(getApplication())
            VigilanteWorker.revisarAhora(getApplication())

            _salida.update { it.copy(vigilados = guardados, firmando = false) }
            _uiState.update {
                it.copy(
                    message = Mensaje("watchlist_firmada", numero = guardados.size),
                    verificacion = verificacion ?: it.verificacion,
                )
            }
        } catch (e: SeekerConnectException) {
            _salida.update {
                it.copy(firmando = false, error = Mensaje("firma_rechazada", detalle = "${e.code}"))
            }
        } catch (e: Exception) {
            _salida.update { it.copy(firmando = false, error = aMensaje(e)) }
        }
    }

    /** Trae del proxy la watchlist que esa billetera ya tenía firmada. */
    fun cargarWatchlist(direccion: String) = viewModelScope.launch {
        runCatching { api.watchlist(direccion) }
            .onSuccess { (pools, verificada) ->
                _salida.update { it.copy(vigilados = pools) }
                if (verificada) _uiState.update { it.copy(verificacion = VerificacionSeeker(true, null)) }
            }
    }

    /**
     * SKR y Genesis Token de la billetera. Si falla no se muestra un error: la
     * tarjeta simplemente no aparece, y lo que la persona vino a ver —la
     * salida— sigue igual.
     */
    fun cargarSeeker(direccion: String) = viewModelScope.launch {
        // Se pide justo cuando la billetera devuelve la autorización, con la
        // billetera todavía al frente: Android le corta la red a la app de
        // atrás y el primer intento falla. Por eso, con reintentos.
        runCatching { conReintentos(veces = 5) { api.billetera(direccion) } }
            .onSuccess { b -> _uiState.update { if (it.address == direccion) it.copy(seeker = b) else it } }
    }

    /**
     * ¿Puedo salir con MIS SKR? El monto de la pregunta pasa a ser lo que
     * valen tus SKR hoy, y se abre la salida de SKR por su pool más profundo.
     * Sin SKR, se lee igual la salida de SKR con el monto que ya tenías.
     */
    fun salirConMiSkr() {
        val seeker = _uiState.value.seeker ?: return
        seeker.skrValorUsd?.takeIf { it >= 1.0 }?.let { valor ->
            val redondeado = kotlin.math.round(valor)
            _salida.update { it.copy(posicionUsd = redondeado) }
            Memoria(getApplication()).posicionUsd = redondeado
            // La lista de atrás se pidió con el monto anterior: al cerrar el
            // detalle se vuelve a pedir con este.
            listaVieja = true
        }
        abrirToken(seeker.skrMint.ifBlank { SKR_MINT })
    }

    fun cambiarPosicion(usd: Double) {
        _salida.update { it.copy(posicionUsd = usd) }
        // La revisión en segundo plano usa el mismo tamaño: si no, te avisaría
        // de una salida que no es la tuya.
        Memoria(getApplication()).posicionUsd = usd
        // La lectura y la lista se recalculan con el nuevo tamaño: el
        // porcentaje del pool que representa tu salida depende de esto, y es
        // justo el hallazgo que más cambia de nivel.
        //
        // Pero al dejar de escribir, no en cada tecla: "2500" son cuatro teclas
        // y eran cuatro listas pedidas, con la pantalla parpadeando en cada una.
        recalculo?.cancel()
        recalculo = viewModelScope.launch {
            delay(ESPERA_AL_ESCRIBIR)
            recalculo = null
            val abierto = _salida.value.poolAbierto
            if (abierto != null) abrirPool(abierto) else cargarLista()
        }
    }

    private var recalculo: Job? = null

    /** La lista que quedo detras del detalle se pidio con otro monto. */
    private var listaVieja = false

    /**
     * Abrir un pool ya usa el monto nuevo, asi que el recalculo pendiente sobra:
     * lo unico que pediria es la misma lectura otra vez. La lista si queda
     * vieja, y se vuelve a pedir al cerrar el detalle.
     */
    private fun saltarRecalculo() {
        if (recalculo == null) return
        recalculo?.cancel()
        recalculo = null
        listaVieja = true
    }

    /**
     * Una revisión ahora mismo, por el mismo camino que la periódica.
     *
     * Existe porque una alerta que solo se puede ver esperando media hora no se
     * puede ni demostrar ni depurar. Y pasa por WorkManager en vez de llamar a
     * la API directo: si este botón probara otro camino, podría funcionar él y
     * no funcionar la alerta de verdad.
     */
    fun revisarAhora() {
        val memoria = Memoria(getApplication())
        if (memoria.pools.isEmpty()) {
            _salida.update {
                it.copy(error = Mensaje("sin_watchlist"))
            }
            return
        }
        VigilanteWorker.revisarAhora(getApplication())
        _uiState.update { it.copy(message = Mensaje("revisando", numero = memoria.pools.size)) }
    }

    fun connect(host: ComponentActivity) = host.lifecycleScope.launch {
        perform { seekerConnect.connect(host); null }
    }

    fun disconnect() = viewModelScope.launch {
        perform { seekerConnect.disconnect(); null }
    }

    private suspend fun perform(action: suspend () -> Mensaje?) {
        _uiState.update { it.copy(isLoading = true, message = null) }
        try {
            val message = action()
            _uiState.update { it.copy(message = message) }
        } catch (e: SeekerConnectException) {
            _uiState.update { it.copy(message = Mensaje("fallo_billetera", detalle = "${e.code}")) }
        } finally {
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    /**
     * De una excepción al id con el que se habla de ella.
     *
     * El `message` de la excepción NO se enseña nunca: si viene del proxy está
     * en el idioma del servidor, y si viene de la JVM está en el del sistema de
     * la JVM. Un fallo del proxy ya trae su id; cualquier otra cosa —sin red,
     * DNS, un timeout— es "no se pudo hablar con el proxy", que además es lo
     * que la persona puede hacer algo al respecto.
     */
    /**
     * Reintenta solo los fallos de red. Un "no" del proxy (ApiException) no se
     * reintenta: mandar la misma firma otra vez daría el mismo "no".
     */
    private suspend fun <T> conReintentos(veces: Int = 3, bloque: suspend () -> T): T {
        repeat(veces - 1) { intento ->
            try {
                return bloque()
            } catch (e: java.io.IOException) {
                // ApiException también es IOException: esa se deja pasar.
                if (e is Api.ApiException) throw e
                delay(1_000L * (intento + 1))
            }
        }
        return bloque()
    }

    private fun aMensaje(e: Throwable): Mensaje = when (e) {
        is Api.ApiException -> Mensaje(e.idError)
        is FirmaCortaException -> Mensaje("firma_corta", numero = e.bytes)
        else -> {
            // Lo que cae aqui no tiene id propio: queda en el log para poder
            // distinguir una red caida de un fallo de la billetera.
            android.util.Log.w("KYWO", "error sin id", e)
            Mensaje("sin_conexion")
        }
    }
}
