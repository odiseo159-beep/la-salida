package com.la_salida.aviso

import android.content.Context
import com.la_salida.datos.EstadoVigilado
import com.la_salida.datos.Nivel
import com.la_salida.datos.RazonDeAviso

/**
 * Lo que la app ya te dijo.
 *
 * Esto es lo que hace que la alerta sea una alerta y no un reporte. Sin memoria
 * de lo que viste la vez pasada, un trabajo que corre cada media hora te
 * avisaria cada media hora de lo mismo, y a la tercera vez dejarias de leerlo.
 *
 * Vive en el telefono y no en el servidor a proposito. El servidor no necesita
 * saber que pools miras tu para que el aviso funcione, y si lo guardara estaria
 * guardando el historial de quien vigila que.
 */
class Memoria(contexto: Context) {

    private val prefs = contexto.getSharedPreferences("vigilancia", Context.MODE_PRIVATE)

    /** Lo que se vio de un pool la ultima vez que se reviso. */
    data class Visto(val nivel: Nivel, val hallazgos: Set<String>)

    var pools: List<String>
        get() = prefs.getString(POOLS, "")?.split(",")?.filter { it.isNotBlank() } ?: emptyList()
        set(valor) = prefs.edit().putString(POOLS, valor.joinToString(",")).apply()

    /** El tamano de posicion con el que se revisa en segundo plano. */
    var posicionUsd: Double
        get() = prefs.getFloat(POSICION, 1_000f).toDouble()
        set(valor) = prefs.edit().putFloat(POSICION, valor.toFloat()).apply()

    fun visto(direccion: String): Visto? {
        val nivel = prefs.getString(nivelDe(direccion), null) ?: return null
        val hallazgos = prefs.getString(hallazgosDe(direccion), "")
            ?.split(",")?.filter { it.isNotBlank() }?.toSet() ?: emptySet()
        return Visto(Nivel.valueOf(nivel), hallazgos)
    }

    fun guardar(direccion: String, visto: Visto) {
        prefs.edit()
            .putString(nivelDe(direccion), visto.nivel.name)
            .putString(hallazgosDe(direccion), visto.hallazgos.joinToString(","))
            .apply()
    }

    /** Olvida lo visto, para que la proxima revision cuente como la primera. */
    fun olvidar() {
        prefs.edit().apply {
            for (clave in prefs.all.keys) {
                if (clave.startsWith(PREFIJO_NIVEL) || clave.startsWith(PREFIJO_HALLAZGOS)) {
                    remove(clave)
                }
            }
        }.apply()
    }

    private fun nivelDe(direccion: String) = PREFIJO_NIVEL + direccion
    private fun hallazgosDe(direccion: String) = PREFIJO_HALLAZGOS + direccion

    companion object {
        private const val POOLS = "pools"
        private const val POSICION = "posicion"
        private const val PREFIJO_NIVEL = "nivel:"
        private const val PREFIJO_HALLAZGOS = "hallazgos:"

        /**
         * Lo que se recuerda de un estado recien leido: el nivel, y que
         * hallazgos NO son meramente informativos. Los de nivel info se dejan
         * fuera a proposito: "el pool tiene 218 dias" aparece y desaparece
         * segun el redondeo, y no es motivo para despertarte.
         */
        fun aVisto(estado: EstadoVigilado, antes: Visto? = null): Visto {
            val hallazgos =
                estado.hallazgos.filter { it.nivel != Nivel.INFO }.map { it.id }.toSet()
            // Lo que la vez pasada estaba y esta vez NO SE PUDO MIRAR sigue en
            // pie: que una consulta no responda no es que el pool mejorara. Sin
            // esto, el mismo problema de siempre volveria a avisar como si fuera
            // nuevo en cuanto la consulta respondiera otra vez.
            val sinMirar = estado.faltantes.map { it.id }.toSet()
            val heredados = antes?.hallazgos.orEmpty().intersect(sinMirar)
            return Visto(
                nivel = if (antes != null && heredados.isNotEmpty()) {
                    maxOf(estado.nivel, antes.nivel)
                } else {
                    estado.nivel
                },
                hallazgos = hallazgos + heredados,
            )
        }

        /**
         * Por que avisar de este pool, o null si no hay por que.
         *
         * Tres casos, y solo tres:
         *  - Nunca lo habiamos revisado y ya hay algo: lo que esta pasando hoy
         *    es noticia la primera vez, aunque no haya cambiado nada.
         *  - Empeoro de nivel.
         *  - Sigue en el mismo nivel pero aparecio un hallazgo que no estaba:
         *    pasar de "se apago" a "se apago Y retiraron liquidez" es nuevo.
         *
         * Un pool que mejora NO avisa. Es una buena noticia, y una buena noticia
         * no justifica una notificacion.
         */
        fun razonParaAvisar(antes: Visto?, ahora: Visto): RazonDeAviso? = when {
            antes == null -> if (ahora.nivel != Nivel.INFO) RazonDeAviso.PRIMERA_REVISION else null
            ahora.nivel > antes.nivel -> RazonDeAviso.SUBIO_DE_NIVEL
            (ahora.hallazgos - antes.hallazgos).isNotEmpty() -> RazonDeAviso.HALLAZGO_NUEVO
            else -> null
        }
    }
}
