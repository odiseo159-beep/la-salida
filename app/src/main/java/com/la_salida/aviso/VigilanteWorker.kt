package com.la_salida.aviso

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.la_salida.datos.Api
import com.la_salida.ui.Idioma
import java.util.concurrent.TimeUnit

/**
 * El trabajo que revisa tus pools cuando no estas mirando.
 *
 * Es el producto. Una app que te dice el estado de un pool cuando la abres te
 * sirve si ya sospechabas; la que te avisa sin que la abras te sirve cuando no
 * sospechabas nada, que es cuando se pierde el dinero.
 *
 * El mismo codigo corre en la revision periodica y en el boton "revisar ahora",
 * a proposito: si el boton probara otro camino, la demo funcionaria y la alerta
 * de verdad no.
 */
class VigilanteWorker(
    contexto: Context,
    parametros: WorkerParameters,
) : CoroutineWorker(contexto, parametros) {

    override suspend fun doWork(): Result {
        val memoria = Memoria(applicationContext)
        val pools = memoria.pools
        // Sin watchlist firmada no hay nada que vigilar. No es un fallo.
        if (pools.isEmpty()) return Result.success()

        val estados = try {
            Api().vigilancia(pools, memoria.posicionUsd)
        } catch (e: Exception) {
            // Reintentar y no fallar: el proxy caido o sin red es temporal, y
            // WorkManager espera con retroceso exponencial.
            return Result.retry()
        }

        val avisos = mutableListOf<Avisos.Aviso>()
        val sinAvisar = mutableListOf<Pair<String, Memoria.Visto>>()
        for (estado in estados) {
            if (estado.direccion.isEmpty()) continue
            val antes = memoria.visto(estado.direccion)
            val ahora = Memoria.aVisto(estado, antes)
            val razon = Memoria.razonParaAvisar(antes, ahora)
            if (razon == null) {
                // Se guarda aunque no se avise: lo que importa es que la
                // proxima comparacion sea contra lo ultimo que se LEYO, no
                // contra lo ultimo que se dijo. Si no, un pool que empeora de a
                // poco avisaria una vez y despues callaria.
                memoria.guardar(estado.direccion, ahora)
            } else {
                avisos += Avisos.Aviso(
                    estado = estado,
                    razon = razon,
                    nuevos = ahora.hallazgos - (antes?.hallazgos ?: emptySet()),
                )
                // Esto se guarda SOLO si la notificacion llega de verdad. Firmar
                // la watchlist dispara una revision al instante, y en ese momento
                // el permiso de notificar puede no estar concedido todavia: si
                // guardaramos aqui, ese primer aviso —el que dice como estan hoy
                // los pools que acabas de marcar— se perderia para siempre.
                sinAvisar += estado.direccion to ahora
            }
        }

        if (avisos.isEmpty()) return Result.success()

        val entregado = Avisos.lanzar(applicationContext, avisos, Idioma.delSistema())
        if (!entregado) {
            // Sin permiso para notificar no hay nada que reintentar ahora: lo
            // concede la persona, no el sistema. No se guarda lo visto, asi que
            // la proxima revision —o el boton "Revisar ahora"— vuelve a contarlo.
            return Result.success()
        }
        for ((direccion, visto) in sinAvisar) memoria.guardar(direccion, visto)
        return Result.success()
    }

    companion object {
        private const val PERIODICO = "vigilancia-periodica"
        private const val AHORA = "vigilancia-ahora"

        /**
         * Programa la revision periodica.
         *
         * Quince minutos es el piso que impone Android para trabajo periodico, y
         * se pide media hora: con quince el sistema igual lo agrupa con otros
         * despertares, asi que pedir el minimo solo gasta bateria sin ganar
         * puntualidad.
         *
         * KEEP y no REPLACE: llamar a esto cada vez que se firma la watchlist no
         * debe reiniciar el reloj, o firmar seguido dejaria el trabajo sin correr
         * nunca.
         */
        fun programar(contexto: Context) {
            WorkManager.getInstance(contexto).enqueueUniquePeriodicWork(
                PERIODICO,
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<VigilanteWorker>(30, TimeUnit.MINUTES)
                    .setConstraints(
                        Constraints.Builder()
                            .setRequiredNetworkType(NetworkType.CONNECTED)
                            .build(),
                    )
                    .build(),
            )
        }

        /** Una revision ahora mismo, por el mismo camino que la periodica. */
        fun revisarAhora(contexto: Context) {
            WorkManager.getInstance(contexto).enqueueUniqueWork(
                AHORA,
                ExistingWorkPolicy.REPLACE,
                OneTimeWorkRequestBuilder<VigilanteWorker>()
                    .setConstraints(
                        Constraints.Builder()
                            .setRequiredNetworkType(NetworkType.CONNECTED)
                            .build(),
                    )
                    .build(),
            )
        }

        /** Deja de vigilar. */
        fun detener(contexto: Context) {
            WorkManager.getInstance(contexto).cancelUniqueWork(PERIODICO)
        }
    }
}
