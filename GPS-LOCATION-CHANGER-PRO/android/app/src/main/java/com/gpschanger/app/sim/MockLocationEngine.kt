package com.gpschanger.app.sim

import android.annotation.SuppressLint
import android.app.AppOpsManager
import android.content.Context
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Process
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.gpschanger.core.SimulationSample

/**
 * Injection de positions via les API OFFICIELLES de test d'Android :
 *  - LocationManager.addTestProvider / setTestProviderLocation (fournisseurs "gps" et "network")
 *  - FusedLocationProviderClient.setMockMode / setMockLocation (Google Play services)
 *
 * Prérequis : l'application doit être sélectionnée comme
 * « Application de position fictive » dans les Options pour les développeurs.
 * Sinon Android lève une SecurityException.
 */
class MockLocationEngine(private val context: Context) {
    private val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val fused: FusedLocationProviderClient? =
        runCatching { LocationServices.getFusedLocationProviderClient(context) }.getOrNull()
    private val activeProviders = mutableListOf<String>()
    var fusedActive = false
        private set

    /** @throws SecurityException si l'app n'est pas l'application de position fictive. */
    @SuppressLint("MissingPermission")
    fun start() {
        for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            try {
                runCatching { lm.removeTestProvider(provider) }
                @Suppress("DEPRECATION")
                lm.addTestProvider(
                    provider,
                    /* requiresNetwork */ provider == LocationManager.NETWORK_PROVIDER,
                    /* requiresSatellite */ provider == LocationManager.GPS_PROVIDER,
                    /* requiresCell */ false,
                    /* hasMonetaryCost */ false,
                    /* supportsAltitude */ true,
                    /* supportsSpeed */ true,
                    /* supportsBearing */ true,
                    /* powerRequirement = POWER_LOW */ 1,
                    /* accuracy = ACCURACY_FINE */ 1,
                )
                lm.setTestProviderEnabled(provider, true)
                activeProviders += provider
            } catch (e: SecurityException) {
                stop()
                throw e
            } catch (e: Exception) {
                // Certains appareils refusent le fournisseur "network" : on continue avec "gps".
                Log.w(TAG, "Fournisseur $provider indisponible : ${e.message}")
            }
        }
        if (LocationManager.GPS_PROVIDER !in activeProviders) {
            throw IllegalStateException("Impossible de créer le fournisseur GPS de test.")
        }
        fused?.setMockMode(true)
            ?.addOnSuccessListener { fusedActive = true }
            ?.addOnFailureListener { Log.w(TAG, "Fused mock refusé : ${it.message}") }
    }

    @SuppressLint("MissingPermission")
    fun push(sample: SimulationSample, accuracy: Float) {
        for (provider in activeProviders) {
            runCatching { lm.setTestProviderLocation(provider, buildLocation(provider, sample, accuracy)) }
                .onFailure { Log.w(TAG, "setTestProviderLocation($provider) : ${it.message}") }
        }
        if (fusedActive) {
            fused?.setMockLocation(buildLocation("fused", sample, accuracy))
        }
    }

    @SuppressLint("MissingPermission")
    fun stop() {
        if (fusedActive) runCatching { fused?.setMockMode(false) }
        fusedActive = false
        for (provider in activeProviders) {
            runCatching { lm.setTestProviderEnabled(provider, false) }
            runCatching { lm.removeTestProvider(provider) }
        }
        activeProviders.clear()
    }

    private fun buildLocation(provider: String, s: SimulationSample, accuracy: Float) =
        Location(provider).apply {
            latitude = s.point.latitude
            longitude = s.point.longitude
            altitude = s.point.altitude
            this.accuracy = accuracy
            speed = s.speedMps.toFloat()
            bearing = s.bearingDegrees.toFloat()
            time = System.currentTimeMillis()
            elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
            verticalAccuracyMeters = accuracy * 1.5f
            speedAccuracyMetersPerSecond = 0.5f
            bearingAccuracyDegrees = 5f
        }

    companion object {
        private const val TAG = "MockLocationEngine"

        /** Vrai si l'app est sélectionnée comme application de position fictive. */
        fun isMockAppSelected(context: Context): Boolean {
            val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_MOCK_LOCATION, Process.myUid(), context.packageName)
            } else {
                @Suppress("DEPRECATION")
                ops.checkOpNoThrow(AppOpsManager.OPSTR_MOCK_LOCATION, Process.myUid(), context.packageName)
            }
            return mode == AppOpsManager.MODE_ALLOWED
        }
    }
}
