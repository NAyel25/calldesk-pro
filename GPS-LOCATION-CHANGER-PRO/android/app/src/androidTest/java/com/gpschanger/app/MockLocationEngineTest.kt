package com.gpschanger.app

import android.Manifest
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import com.gpschanger.app.sim.MockLocationEngine
import com.gpschanger.app.ui.MainActivity
import com.gpschanger.core.GeoPoint
import com.gpschanger.core.RouteSimulator
import org.junit.After
import org.junit.Before
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Tests sur appareil/émulateur : vérifie que la position injectée par les API officielles
 * est bien celle que voit Android.
 */
@RunWith(AndroidJUnit4::class)
class MockLocationEngineTest {
    @get:Rule
    val permissions: GrantPermissionRule =
        GrantPermissionRule.grant(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context: Context = instrumentation.targetContext
    private val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private var engine: MockLocationEngine? = null

    /** Exécute une commande shell et attend sa fin (en lisant toute sa sortie). */
    private fun shell(cmd: String): String {
        val pfd = instrumentation.uiAutomation.executeShellCommand(cmd)
        return ParcelFileDescriptor.AutoCloseInputStream(pfd).bufferedReader().use { it.readText() }
    }

    @Before
    fun enableLocation() {
        shell("cmd location set-location-enabled true")
    }

    private fun setMockApp(allowed: Boolean) {
        shell("appops set ${context.packageName} android:mock_location ${if (allowed) "allow" else "deny"}")
        repeat(20) {
            if (MockLocationEngine.isMockAppSelected(context) == allowed) return
            Thread.sleep(150)
        }
    }

    @After
    fun tearDown() {
        engine?.stop()
        setMockApp(false)
    }

    @Test
    fun refusedWhenNotSelectedAsMockApp() {
        setMockApp(false)
        assertFalse("appops deny non appliqué", MockLocationEngine.isMockAppSelected(context))
        try {
            MockLocationEngine(context).start()
            fail("SecurityException attendue")
        } catch (expected: SecurityException) {
        }
    }

    @Test
    fun injectedLocationIsSeenBySystem() {
        setMockApp(true)
        assertTrue("appops allow non appliqué : " + shell("appops get ${context.packageName} android:mock_location"), MockLocationEngine.isMockAppSelected(context))
        val e = MockLocationEngine(context).also { engine = it }
        e.start()

        val tokyo = GeoPoint(35.6762, 139.6503, 40.0)
        val sample = RouteSimulator(listOf(tokyo), RouteSimulator.WALK).sampleAt(0.0)

        // Écoute la position comme le ferait n'importe quelle autre application.
        val received = LinkedBlockingQueue<Location>()
        val listener = LocationListener { received.add(it) }
        instrumentation.runOnMainSync {
            @Suppress("MissingPermission")
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 0L, 0f, listener, Looper.getMainLooper())
        }
        var loc: Location? = null
        // Une app au premier plan reçoit les positions sans la limitation « arrière-plan » d'Android.
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        try {
            for (i in 0 until 20) {
                e.push(sample, 4f)
                val l = received.poll(500, TimeUnit.MILLISECONDS)
                if (l != null && abs(l.latitude - tokyo.latitude) < 1e-6) { loc = l; break }
            }
        } finally {
            lm.removeUpdates(listener)
            scenario.close()
        }
        assertNotNull("Aucune position GPS reçue (localisation activée : ${lm.isLocationEnabled})", loc)
        loc!!
        assertEquals(tokyo.latitude, loc.latitude, 1e-6)
        assertEquals(tokyo.longitude, loc.longitude, 1e-6)
        assertEquals(40.0, loc.altitude, 0.01)
        assertEquals(4f, loc.accuracy, 0.01f)
        val isMock = if (Build.VERSION.SDK_INT >= 31) loc.isMock else @Suppress("DEPRECATION") loc.isFromMockProvider
        assertTrue("Android doit marquer la position comme fictive", isMock)
    }

    @Test
    fun mainScreenLaunches() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            Thread.sleep(2000)
            assertEquals(Lifecycle.State.RESUMED, scenario.state)
        }
    }
}
