package com.la_salida.aviso

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.la_salida.MainActivity
import com.la_salida.R
import com.la_salida.datos.EstadoVigilado
import com.la_salida.datos.RazonDeAviso
import com.la_salida.ui.AvisoDePool
import com.la_salida.ui.Idioma
import com.la_salida.ui.Textos

/**
 * La notificacion.
 *
 * Es local: la lanza el telefono despues de preguntarle al proxy, sin Firebase
 * ni servidor de push. Eso tiene un costo —el piso de WorkManager es de 15
 * minutos, asi que no es tiempo real— y una ventaja que para esto pesa mas:
 * nadie tiene que registrar tu telefono en ninguna parte para que te avise.
 */
object Avisos {

    private const val CANAL = "salida"
    private const val ID_NOTIFICACION = 1
    const val EXTRA_POOL = "pool"

    /**
     * El canal. Hay que crearlo antes de notificar y es idempotente: crearlo de
     * nuevo con el mismo id no hace nada, asi que se llama sin miedo.
     */
    fun prepararCanal(contexto: Context, idioma: Idioma) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val gestor = contexto.getSystemService(NotificationManager::class.java) ?: return
        val canal = NotificationChannel(
            CANAL,
            if (idioma == Idioma.ES) "Pools que vigilas" else "Pools you watch",
            // Alta, no por defecto: el punto del producto es que te enteres
            // cuando la salida se cierra, y eso no espera a que mires el telefono.
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = if (idioma == Idioma.ES)
                "Avisa cuando la salida de un pool que vigilas empeora."
            else
                "Tells you when the exit from a pool you watch gets worse."
        }
        gestor.createNotificationChannel(canal)
    }

    /**
     * Lo que hay que contar de un pool, y por que.
     *
     * `nuevos` son los hallazgos que no estaban la vez pasada: es lo que
     * convierte "este pool empeoro" en "este pool empeoro PORQUE paso esto".
     */
    data class Aviso(
        val estado: EstadoVigilado,
        val razon: RazonDeAviso,
        val nuevos: Set<String>,
    )

    /**
     * Lanza UNA notificacion con todo lo que cambio.
     *
     * Una y no una por pool: tres notificaciones a la vez se leen como ruido y
     * se descartan juntas. Si cambio un solo pool, la notificacion lo nombra y
     * al tocarla se abre ese pool; si cambiaron varios, resume y abre la lista.
     *
     * Devuelve false si el telefono no dio permiso para notificar, para que
     * quien llama lo pueda decir en pantalla en vez de quedarse callado.
     */
    fun lanzar(contexto: Context, avisos: List<Aviso>, idioma: Idioma): Boolean {
        if (avisos.isEmpty()) return true
        val gestor = NotificationManagerCompat.from(contexto)
        if (!gestor.areNotificationsEnabled()) return false

        prepararCanal(contexto, idioma)
        val texto = Textos.aviso(
            avisos.map {
                AvisoDePool(
                    nombre = it.estado.nombre ?: it.estado.direccion.take(10),
                    nivel = it.estado.nivel,
                    razon = it.razon,
                    nuevos = it.nuevos.toList(),
                )
            },
            idioma,
        )
        val unico = avisos.singleOrNull()

        val intencion = Intent(contexto, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            if (unico != null) putExtra(EXTRA_POOL, unico.estado.direccion)
        }
        val pendiente = PendingIntent.getActivity(
            contexto,
            0,
            intencion,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notificacion = NotificationCompat.Builder(contexto, CANAL)
            .setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle(texto.titulo)
            .setContentText(texto.cuerpo)
            // El cuerpo largo se corta en una linea si no se dice esto, y lo
            // que importa —por que empeoro— suele estar al final.
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto.cuerpo))
            .setContentIntent(pendiente)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        return try {
            gestor.notify(ID_NOTIFICACION, notificacion)
            true
        } catch (e: SecurityException) {
            // Entre el chequeo de arriba y aqui el permiso pudo irse.
            false
        }
    }
}
