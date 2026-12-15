package com.la_salida.datos

import com.la_salida.BuildConfig
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Cliente del proxy de KYWO.
 *
 * La app NUNCA habla con CoinGecko directamente: no lleva la llave. Cualquier
 * cosa empaquetada en un APK se puede extraer, así que la llave vive en el
 * proxy y la app solo consume lecturas ya calculadas.
 */
/** SKR, el token del ecosistema Solana Mobile (mainnet). */
const val SKR_MINT = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3"

class Api(private val base: String = BuildConfig.PROXY_URL) {

    /**
     * Un no del proxy, ya reducido al id con el que la app escribe la frase.
     *
     * `idError` es lo que se enseña (traducido en Textos.kt). El mensaje de la
     * excepción es solo para el log: nunca se pinta, porque viene del servidor
     * y el servidor no sabe en qué idioma está el teléfono.
     */
    class ApiException(
        val idError: String,
        val http: Int? = null,
    ) : IOException("proxy: $idError (HTTP $http)")

    companion object {
        /**
         * El id con el que se habla de un no del proxy.
         *
         * Prefiere el `codigo` del cuerpo, que es el que el proxy declara. Si no
         * viene —un 502 del hosting mientras reinicia, un 429 de un intermediario,
         * una página de error que no es JSON— se decide por el estado HTTP, que
         * es lo único fiable que queda. Pura y sin red: la prueba la llama tal cual.
         */
        fun idDeError(http: Int, codigo: String?): String {
            if (!codigo.isNullOrBlank()) return codigo
            return when {
                http == 429 -> "demasiadas_peticiones"
                http in 500..599 -> "fuente_fallo"
                else -> "proxy_dijo_que_no"
            }
        }
    }

    suspend fun lecturaPorPool(pool: String, posicionUsd: Double?): LecturaDeSalida =
        withContext(Dispatchers.IO) {
            val ruta = buildString {
                append("/v1/exit?network=solana&pool=").append(codificar(pool))
                if (posicionUsd != null) append("&size=").append(posicionUsd)
            }
            aLectura(obtener(ruta))
        }

    suspend fun lecturaPorToken(token: String, posicionUsd: Double?): LecturaDeSalida =
        withContext(Dispatchers.IO) {
            val ruta = buildString {
                append("/v1/exit/token?network=solana&token=").append(codificar(token))
                if (posicionUsd != null) append("&size=").append(posicionUsd)
            }
            aLectura(obtener(ruta))
        }

    /**
     * El mensaje exacto que hay que firmar, y su fecha.
     *
     * Se lo pide al proxy en vez de armarlo aquí: si la app y el servidor
     * escribieran el mensaje por separado, cualquier diferencia de una coma
     * haría que ninguna firma validara, y el error sería invisible.
     */
    suspend fun mensajeDeWatchlist(direccion: String, pools: List<String>): Pair<String, String> =
        withContext(Dispatchers.IO) {
            val ruta = "/v1/watchlist/mensaje?direccion=${codificar(direccion)}" +
                "&pools=${codificar(pools.joinToString(","))}"
            val o = obtener(ruta)
            o.getString("fecha") to o.getString("mensaje")
        }

    /**
     * Guarda la watchlist firmada. Devuelve los pools que quedaron guardados y,
     * si el proxy pudo mirar, si esa billetera tiene un Seeker Genesis Token.
     */
    suspend fun guardarWatchlist(
        direccion: String,
        pools: List<String>,
        fecha: String,
        firmaBase58: String,
    ): Pair<List<String>, VerificacionSeeker?> = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject().apply {
            put("direccion", direccion)
            put("pools", JSONArray(pools))
            put("fecha", fecha)
            put("firma", firmaBase58)
        }
        val o = enviar("/v1/watchlist", cuerpo)
        val guardados = o.optJSONArray("pools") ?: JSONArray()
        val seeker = o.optJSONObject("seeker")?.let {
            VerificacionSeeker(it.optBoolean("verificado"), it.optStringOrNull("razon"))
        }
        (0 until guardados.length()).map { guardados.getString(it) } to seeker
    }

    /** SKR y Genesis Token de la billetera, leídos en mainnet por el proxy. */
    suspend fun billetera(direccion: String): BilleteraSeeker = withContext(Dispatchers.IO) {
        val o = obtener("/v1/billetera?direccion=${codificar(direccion)}")
        val skr = o.optJSONObject("skr") ?: JSONObject()
        val genesis = o.optJSONObject("genesis") ?: JSONObject()
        BilleteraSeeker(
            skrSaldo = skr.optDoubleOrNull("saldo"),
            skrPrecioUsd = skr.optDoubleOrNull("precioUsd"),
            skrValorUsd = skr.optDoubleOrNull("valorUsd"),
            skrMint = skr.optString("mint", SKR_MINT),
            tieneGenesis = if (genesis.isNull("tiene")) null else genesis.optBoolean("tiene"),
        )
    }

    /** La watchlist vigente de una billetera, y si al firmarla quedó verificada como Seeker. */
    suspend fun watchlist(direccion: String): Pair<List<String>, Boolean> = withContext(Dispatchers.IO) {
        val o = obtener("/v1/watchlist?direccion=${codificar(direccion)}")
        val pools = o.optJSONArray("pools") ?: JSONArray()
        (0 until pools.length()).map { pools.getString(it) } to o.optBoolean("seekerVerificado")
    }

    /**
     * El estado de varios pools en una sola llamada.
     *
     * Esto es lo que consulta el trabajo en segundo plano. Una llamada y no una
     * por pool: la API pública corta con 429 a la décima seguida, y un trabajo
     * que se corta a la mitad avisaría de unos pools y callaría de otros.
     */
    suspend fun vigilancia(pools: List<String>, posicionUsd: Double?): List<EstadoVigilado> =
        withContext(Dispatchers.IO) {
            if (pools.isEmpty()) return@withContext emptyList()
            val tamano = posicionUsd?.let { "&size=$it" } ?: ""
            val o = obtener(
                "/v1/vigilancia?network=solana&pools=${codificar(pools.joinToString(","))}$tamano",
            )
            aEstados(o)
        }

    /**
     * Qué mirar hoy, con el nivel de cada pool ya calculado.
     *
     * No es la semilla. La semilla está congelada para que el poller tenga
     * historia; esta lista se consulta en vivo, porque una lista de pools de
     * hace días es una lista de pools que ya murieron, y una pantalla donde
     * todas las filas están en alarma no deja nada que decidir.
     */
    suspend fun lista(fuente: String, posicionUsd: Double?): Pair<List<EstadoVigilado>, Atribucion?> =
        withContext(Dispatchers.IO) {
            val tamano = posicionUsd?.let { "&size=$it" } ?: ""
            val o = obtener("/v1/lista?network=solana&fuente=${codificar(fuente)}$tamano")
            aEstados(o) to aAtribucion(o.optJSONObject("atribucion"))
        }

    /**
     * El mismo parseo para la lista y para la vigilancia.
     *
     * Uno y no dos a propósito: las dos rutas devuelven la misma forma, y dos
     * parseos que se van separando es la clase de cosa que se descubre el día
     * de la demo.
     */
    private fun aEstados(o: JSONObject): List<EstadoVigilado> {
        val arreglo = o.optJSONArray("pools") ?: JSONArray()
        return (0 until arreglo.length()).map { i ->
            val e = arreglo.getJSONObject(i)
            val p = e.optJSONObject("pool")
            val hs = e.optJSONArray("hallazgos") ?: JSONArray()
            val fs = e.optJSONArray("faltantes") ?: JSONArray()
            EstadoVigilado(
                direccion = p?.optString("address") ?: "",
                nombre = p?.optStringOrNull("name"),
                reservaUsd = p?.optDoubleOrNull("reserveUsd"),
                nivel = Nivel.de(e.optStringOrNull("nivel")),
                hallazgos = (0 until hs.length()).map { k ->
                    val h = hs.getJSONObject(k)
                    HallazgoBreve(h.optString("id"), Nivel.de(h.optStringOrNull("level")))
                },
                faltantes = (0 until fs.length()).map { k ->
                    val f = fs.getJSONObject(k)
                    Faltante(f.optString("id"), f.optString("razon"))
                },
            )
        }
    }

    /** Dice si el proxy está vivo, si tiene llave Analyst y a quién atribuir. */
    suspend fun salud(): Salud = withContext(Dispatchers.IO) {
        val o = obtener("/health")
        val falta = o.optJSONArray("sinLlaveFalta") ?: JSONArray()
        Salud(
            llaveAnalyst = o.optBoolean("llaveAnalyst"),
            falta = (0 until falta.length()).map { falta.getString(it) },
            atribucion = aAtribucion(o.optJSONObject("atribucion")),
        )
    }

    private fun obtener(ruta: String): JSONObject {
        val conexion = (URL(base + ruta).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10_000
            readTimeout = 20_000
            setRequestProperty("accept", "application/json")
        }
        try {
            val codigo = conexion.responseCode
            val cuerpo = (if (codigo in 200..299) conexion.inputStream else conexion.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            if (codigo !in 200..299) {
                // El `error` del cuerpo NO se lee: es prosa del servidor, en un
                // idioma que no tiene por qué ser el del teléfono.
                val id = runCatching { JSONObject(cuerpo).optString("codigo") }.getOrNull()
                throw ApiException(idDeError(codigo, id), codigo)
            }
            return JSONObject(cuerpo)
        } finally {
            conexion.disconnect()
        }
    }

    private fun enviar(ruta: String, cuerpo: JSONObject): JSONObject {
        val conexion = (URL(base + ruta).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10_000
            readTimeout = 20_000
            setRequestProperty("accept", "application/json")
            setRequestProperty("content-type", "application/json")
        }
        try {
            conexion.outputStream.use { it.write(cuerpo.toString().toByteArray()) }
            val codigo = conexion.responseCode
            val texto = (if (codigo in 200..299) conexion.inputStream else conexion.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            if (codigo !in 200..299) {
                val id = runCatching { JSONObject(texto).optString("codigo") }.getOrNull()
                throw ApiException(idDeError(codigo, id), codigo)
            }
            return JSONObject(texto)
        } finally {
            conexion.disconnect()
        }
    }

    private fun aLectura(o: JSONObject): LecturaDeSalida {
        val p = o.getJSONObject("pool")
        val hallazgos = o.optJSONArray("hallazgos") ?: JSONArray()
        val faltantes = o.optJSONArray("faltantes") ?: JSONArray()
        return LecturaDeSalida(
            pool = Pool(
                direccion = p.optString("address"),
                nombre = p.optStringOrNull("name"),
                dex = p.optStringOrNull("dex"),
                reservaUsd = p.optDoubleOrNull("reserveUsd"),
                tokenBase = p.optStringOrNull("baseToken"),
            ),
            nivel = Nivel.de(o.optStringOrNull("nivel")),
            hallazgos = (0 until hallazgos.length()).map { aHallazgo(hallazgos.getJSONObject(it)) },
            faltantes = (0 until faltantes.length()).map {
                val f = faltantes.getJSONObject(it)
                Faltante(f.optString("id"), f.optString("razon"))
            },
            medidoEn = o.optStringOrNull("medidoEn"),
            atribucion = aAtribucion(o.optJSONObject("atribucion")),
            historia = aHistoria(o.optJSONObject("historia")),
        )
    }

    /**
     * La historia, o null si el proxy no la manda. Ausente y vacia no son lo
     * mismo: ausente es un proxy viejo y no se dibuja nada; vacia viene con
     * `razon` y se explica.
     */
    private fun aHistoria(o: JSONObject?): Historia? {
        if (o == null) return null
        val puntos = o.optJSONArray("puntos") ?: JSONArray()
        val cambios = o.optJSONObject("cambios")
        return Historia(
            razon = o.optStringOrNull("razon"),
            cuantas = o.optInt("cuantas", 0),
            desdeHoras = o.optDoubleOrNull("desdeHoras"),
            puntos = (0 until puntos.length()).map {
                val x = puntos.getJSONObject(it)
                PuntoDeHistoria(
                    haceHoras = x.optDouble("haceHoras", 0.0),
                    reservaUsd = x.optDoubleOrNull("reservaUsd"),
                    precioUsd = x.optDoubleOrNull("precioUsd"),
                    volumen24 = x.optDoubleOrNull("volumen24"),
                    shareVendedores24 = x.optDoubleOrNull("shareVendedores24"),
                    top10 = x.optDoubleOrNull("top10"),
                )
            },
            cambios = cambios?.keys()?.asSequence()?.mapNotNull { clave ->
                val c = cambios.optJSONObject(clave) ?: return@mapNotNull null
                val de = c.optDoubleOrNull("de") ?: return@mapNotNull null
                val a = c.optDoubleOrNull("a") ?: return@mapNotNull null
                clave to CambioDeHistoria(
                    de = de,
                    a = a,
                    share = c.optDoubleOrNull("share"),
                    salto = c.optDoubleOrNull("salto"),
                )
            }?.toMap() ?: emptyMap(),
        )
    }

    /**
     * La atribucion viene del proxy y no se arma aqui: la app no sabe si los
     * datos salieron de CoinGecko o de la API publica de GeckoTerminal, y
     * atribuirselos al equivocado esta prohibido por la guia de marca.
     */
    private fun aAtribucion(o: JSONObject?): Atribucion? {
        if (o == null) return null
        val texto = o.optStringOrNull("texto") ?: return null
        val enlace = o.optStringOrNull("enlace") ?: return null
        return Atribucion(texto = texto, enlace = enlace)
    }

    private fun aHallazgo(o: JSONObject): Hallazgo {
        val datos = o.optJSONObject("datos")
        val ev = o.optJSONObject("evidencia")
        return Hallazgo(
            id = o.optString("id"),
            nivel = Nivel.de(o.optStringOrNull("level")),
            valor = o.optDoubleOrNull("valor"),
            fuente = aFuente(o.optJSONObject("fuente")),
            datos = datos?.let { d -> d.keys().asSequence().associateWith { d.get(it) } } ?: emptyMap(),
            escala = aEscala(o.optJSONObject("umbral")),
            evidencia = ev?.let {
                Evidencia(
                    txHash = it.optString("txHash"),
                    billetera = it.optString("from"),
                    en = it.optString("at"),
                    usd = it.optDoubleOrNull("usd"),
                )
            },
        )
    }

    /**
     * Los umbrales, solo si vienen los dos y en orden. Sin eso no hay escala que
     * dibujar: la edad manda solo `atencion`, y el apagon manda otras claves.
     */
    private fun aEscala(o: JSONObject?): Escala? {
        val atencion = o?.optDoubleOrNull("atencion") ?: return null
        val alarma = o.optDoubleOrNull("alarma") ?: return null
        return if (atencion > 0 && alarma > atencion) Escala(atencion, alarma) else null
    }

    private fun aFuente(o: JSONObject?): Fuente? {
        if (o == null) return null
        val endpoint = o.optStringOrNull("endpoint") ?: return null
        val campos = o.optJSONArray("campos")
        return Fuente(
            endpoint = endpoint,
            campos = (0 until (campos?.length() ?: 0)).mapNotNull { campos?.optString(it) },
            plan = o.optStringOrNull("plan"),
        )
    }

    private fun codificar(valor: String): String = URLEncoder.encode(valor, "UTF-8")
}

private fun JSONObject.optStringOrNull(clave: String): String? =
    if (isNull(clave)) null else optString(clave).takeIf { it.isNotEmpty() }

private fun JSONObject.optDoubleOrNull(clave: String): Double? =
    if (isNull(clave)) null else optDouble(clave).takeIf { !it.isNaN() }
