package com.gpschanger.app.sim

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.gpschanger.app.R
import com.gpschanger.app.ui.MainActivity
import com.gpschanger.core.GeoPoint
import com.gpschanger.core.RouteSimulator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * Service au premier plan : diffuse la position simulée toutes les secondes,
 * même quand l'application est en arrière-plan. Une notification permanente
 * indique que la simulation est active et permet de l'arrêter.
 */
class MockLocationService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var job: Job? = null
    private var engine: MockLocationEngine? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> startSimulation(intent)
            else -> { stopSimulation(); stopSelf() }
        }
        return START_NOT_STICKY
    }

    private fun startSimulation(intent: Intent) {
        val coords = intent.getDoubleArrayExtra(EXTRA_POINTS) ?: return stopSelf()
        val points = coords.toList().chunked(3).map { GeoPoint(it[0], it[1], it[2]) }
        val speed = intent.getDoubleExtra(EXTRA_SPEED, RouteSimulator.WALK)
        val loop = intent.getBooleanExtra(EXTRA_LOOP, false)
        val accuracy = intent.getFloatExtra(EXTRA_ACCURACY, 5f)

        createChannel()
        ServiceCompat.startForeground(
            this, NOTIF_ID, notification(points.size),
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0,
        )

        job?.cancel()
        engine?.stop()
        val e = MockLocationEngine(this)
        try {
            e.start()
        } catch (ex: SecurityException) {
            SimulationBus.fail(
                "Android refuse la position fictive. Ouvrez Options pour les développeurs ▸ " +
                    "« Sélectionner une application de position fictive » ▸ GPS Location Changer Pro."
            )
            stopEverything()
            return
        } catch (ex: Exception) {
            SimulationBus.fail(ex.message ?: "Erreur inconnue")
            stopEverything()
            return
        }
        engine = e

        val simulator = RouteSimulator(points, speed, loop)
        val t0 = SystemClock.elapsedRealtime()
        job = scope.launch {
            while (isActive) {
                val elapsed = (SystemClock.elapsedRealtime() - t0) / 1000.0
                val sample = simulator.sampleAt(elapsed)
                // On continue d'envoyer la dernière position après l'arrivée,
                // sinon Android revient à la vraie position.
                e.push(sample, accuracy)
                SimulationBus.running(sample, accuracy, e.fusedActive)
                delay(UPDATE_INTERVAL_MS)
            }
        }
    }

    private fun stopSimulation() {
        job?.cancel()
        job = null
        engine?.stop()
        engine = null
        SimulationBus.idle()
    }

    private fun stopEverything() {
        stopSimulation()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopSimulation()
        scope.cancel()
        super.onDestroy()
    }

    private fun createChannel() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, "Simulation GPS", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Affichée tant qu'une position simulée est active"
            }
        )
    }

    private fun notification(count: Int): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val stop = PendingIntent.getService(
            this, 1, Intent(this, MockLocationService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val text = if (count == 1) "Position fixe simulée" else
            String.format(Locale.FRANCE, "Trajet simulé (%d points)", count)
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("GPS Location Changer Pro actif")
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(0, "Arrêter", stop)
            .build()
    }

    companion object {
        private const val CHANNEL = "simulation"
        private const val NOTIF_ID = 42
        private const val UPDATE_INTERVAL_MS = 1000L
        const val ACTION_START = "com.gpschanger.app.START"
        const val ACTION_STOP = "com.gpschanger.app.STOP"
        private const val EXTRA_POINTS = "points"
        private const val EXTRA_SPEED = "speed"
        private const val EXTRA_LOOP = "loop"
        private const val EXTRA_ACCURACY = "accuracy"

        fun start(context: Context, points: List<GeoPoint>, speedMps: Double, loop: Boolean, accuracy: Float) {
            val flat = points.flatMap { listOf(it.latitude, it.longitude, it.altitude) }.toDoubleArray()
            val intent = Intent(context, MockLocationService::class.java)
                .setAction(ACTION_START)
                .putExtra(EXTRA_POINTS, flat)
                .putExtra(EXTRA_SPEED, speedMps)
                .putExtra(EXTRA_LOOP, loop)
                .putExtra(EXTRA_ACCURACY, accuracy)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, MockLocationService::class.java).setAction(ACTION_STOP))
        }
    }
}
