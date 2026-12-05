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
 * Cliente del proxy de La Salida.
 *
 * La app NUNCA habla con CoinGecko directamente: no lleva la llave. Cualquier
 * cosa empaquetada en un APK se puede extraer, así que la llave vive en el
 * proxy y la app solo consume lecturas ya calculadas.
 */
class Api(private val base: String = BuildConfig.PROXY_URL) {

    class ApiException(mensaje: String, val codigo: Int? = null) : IOException(mensaje)

    suspend fun semilla(): List<PoolSemilla> = withContext(Dispatchers.IO) {
        val raiz = obtener("/v1/semilla")
        val arreglo = raiz.optJSONArray("pools") ?: JSONArray()
        (0 until arreglo.length()).map { i ->
            val o = arreglo.getJSONObject(i)
            PoolSemilla(
                direccion = o.getString("poolAddress"),
                nombre = o.optStringOrNull("name"),
                dex = o.optStringOrNull("dex"),
                tokenBase = o.optStringOrNull("baseToken"),
            )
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

    /** Dice si el proxy está vivo y si tiene llave Analyst. */
    suspend fun salud(): Pair<Boolean, List<String>> = withContext(Dispatchers.IO) {
        val o = obtener("/health")
        val falta = o.optJSONArray("sinLlaveFalta") ?: JSONArray()
        o.optBoolean("llaveAnalyst") to (0 until falta.length()).map { falta.getString(it) }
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
                val mensaje = runCatching { JSONObject(cuerpo).optString("error") }
                    .getOrNull()
                    ?.takeIf { it.isNotBlank() }
                    ?: "El proxy respondió $codigo"
                throw ApiException(mensaje, codigo)
            }
            return JSONObject(cuerpo)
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
        )
    }

    private fun aHallazgo(o: JSONObject): Hallazgo {
        val datos = o.optJSONObject("datos")
        val ev = o.optJSONObject("evidencia")
        return Hallazgo(
            id = o.optString("id"),
            nivel = Nivel.de(o.optStringOrNull("level")),
            valor = o.optDoubleOrNull("valor"),
            fuente = o.optStringOrNull("fuente"),
            datos = datos?.let { d -> d.keys().asSequence().associateWith { d.get(it) } } ?: emptyMap(),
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

    private fun codificar(valor: String): String = URLEncoder.encode(valor, "UTF-8")
}

private fun JSONObject.optStringOrNull(clave: String): String? =
    if (isNull(clave)) null else optString(clave).takeIf { it.isNotEmpty() }

private fun JSONObject.optDoubleOrNull(clave: String): Double? =
    if (isNull(clave)) null else optDouble(clave).takeIf { !it.isNaN() }
