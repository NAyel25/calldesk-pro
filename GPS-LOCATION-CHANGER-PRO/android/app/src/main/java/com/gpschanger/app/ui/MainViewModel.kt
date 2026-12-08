package com.gpschanger.app.ui

import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Looper
import androidx.core.location.LocationManagerCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.gpschanger.app.data.FavoritesStore
import com.gpschanger.app.data.GeocodingClient
import com.gpschanger.app.data.SearchResult
import com.gpschanger.app.sim.MockLocationEngine
import com.gpschanger.app.sim.MockLocationService
import com.gpschanger.app.sim.SimulationBus
import com.gpschanger.core.CoordinateParser
import com.gpschanger.core.Favorite
import com.gpschanger.core.GeoPoint
import com.gpschanger.core.Gpx
import com.gpschanger.core.RouteSimulator
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class Mode { POINT, ROUTE }

data class CameraRequest(val point: GeoPoint, val zoom: Double?, val id: Long = System.nanoTime())

/** Lecture de la position réellement vue par Android (mode développeur). */
data class Readback(
    val provider: String,
    val point: GeoPoint,
    val accuracy: Float,
    val isMock: Boolean,
    val receivedAt: Long,
)

data class UiState(
    val mode: Mode = Mode.POINT,
    val target: GeoPoint = GeoPoint(48.85837, 2.294481, 35.0), // Tour Eiffel
    val route: List<GeoPoint> = emptyList(),
    val altitude: Double = 35.0,
    val accuracy: Float = 5f,
    val speedMps: Double = RouteSimulator.WALK,
    val loop: Boolean = false,
    val query: String = "",
    val results: List<SearchResult> = emptyList(),
    val searching: Boolean = false,
    val message: String? = null,
    val devMode: Boolean = false,
    val readback: Readback? = null,
    val camera: CameraRequest? = null,
    val mockAppSelected: Boolean = false,
) {
    /** Points qui seront réellement simulés. */
    val simulatedPoints: List<GeoPoint>
        get() = (if (mode == Mode.POINT) listOf(target) else route).map { it.copy(altitude = altitude) }
}

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val _ui = MutableStateFlow(UiState())
    val ui: StateFlow<UiState> = _ui.asStateFlow()

    private val favoritesStore = FavoritesStore(app)
    val favorites: StateFlow<List<Favorite>> = favoritesStore.favorites
    val simulation = SimulationBus.status

    private val geocoder = GeocodingClient()
    private var searchJob: Job? = null

    init {
        refreshMockStatus()
        _ui.update { it.copy(camera = CameraRequest(it.target, 16.0)) }
    }

    fun refreshMockStatus() {
        _ui.update { it.copy(mockAppSelected = MockLocationEngine.isMockAppSelected(getApplication())) }
    }

    // ---------- Carte ----------
    fun setMode(mode: Mode) = _ui.update { it.copy(mode = mode) }

    fun onMapTap(p: GeoPoint) = _ui.update {
        when (it.mode) {
            Mode.POINT -> it.copy(target = p, results = emptyList())
            Mode.ROUTE -> it.copy(route = it.route + p, results = emptyList())
        }
    }

    /** index = -1 pour le point fixe, sinon index dans le trajet. */
    fun movePoint(index: Int, p: GeoPoint) = _ui.update {
        if (index < 0) it.copy(target = p)
        else it.copy(route = it.route.toMutableList().also { r -> if (index in r.indices) r[index] = p })
    }

    fun removeLastRoutePoint() = _ui.update { it.copy(route = it.route.dropLast(1)) }
    fun clearRoute() = _ui.update { it.copy(route = emptyList()) }

    fun setSpeed(mps: Double) = _ui.update { it.copy(speedMps = mps) }
    fun setLoop(loop: Boolean) = _ui.update { it.copy(loop = loop) }
    fun setAltitude(m: Double) = _ui.update { it.copy(altitude = m) }
    fun setAccuracy(m: Float) = _ui.update { it.copy(accuracy = m) }
    fun dismissMessage() = _ui.update { it.copy(message = null) }
    fun onMessage(text: String) = _ui.update { it.copy(message = text) }
    fun clearSimulationError() = SimulationBus.clearError()

    // ---------- Recherche ----------
    fun onQueryChange(q: String) = _ui.update { it.copy(query = q, results = if (q.isBlank()) emptyList() else it.results) }

    fun search() {
        val q = _ui.value.query.trim()
        if (q.isEmpty()) return
        CoordinateParser.parse(q)?.let { p ->
            selectPoint(p, 16.0)
            return
        }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            _ui.update { it.copy(searching = true, message = null) }
            runCatching { geocoder.search(q) }
                .onSuccess { r ->
                    _ui.update {
                        it.copy(searching = false, results = r, message = if (r.isEmpty()) "Aucun résultat pour « $q »" else null)
                    }
                }
                .onFailure { e -> _ui.update { it.copy(searching = false, message = "Recherche impossible : ${e.message}") } }
        }
    }

    fun pickResult(r: SearchResult) {
        _ui.update { it.copy(query = r.label.substringBefore(',')) }
        selectPoint(r.point, 16.0)
    }

    private fun selectPoint(p: GeoPoint, zoom: Double?) = _ui.update {
        val withPoint = if (it.mode == Mode.POINT) it.copy(target = p) else it.copy(route = it.route + p)
        withPoint.copy(results = emptyList(), camera = CameraRequest(p, zoom))
    }

    // ---------- Favoris ----------
    fun addFavorite(name: String) {
        val s = _ui.value
        val p = if (s.mode == Mode.POINT) s.target else s.route.lastOrNull() ?: return
        favoritesStore.add(name, p.copy(altitude = s.altitude))
        _ui.update { it.copy(message = "Ajouté aux favoris") }
    }

    fun useFavorite(f: Favorite) {
        _ui.update { it.copy(altitude = f.point.altitude) }
        selectPoint(f.point.copy(altitude = 0.0), 16.0)
    }

    fun deleteFavorite(f: Favorite) = favoritesStore.remove(f.id)

    // ---------- Import GPX ----------
    fun importGpx(text: String) {
        val pts = runCatching { Gpx.parse(text) }.getOrDefault(emptyList())
        if (pts.isEmpty()) {
            _ui.update { it.copy(message = "Aucun point trouvé dans ce fichier GPX") }
            return
        }
        _ui.update {
            it.copy(
                mode = if (pts.size == 1) Mode.POINT else Mode.ROUTE,
                target = if (pts.size == 1) pts[0] else it.target,
                route = if (pts.size > 1) pts else it.route,
                altitude = pts[0].altitude,
                camera = CameraRequest(pts[0], 15.0),
                message = "${pts.size} point(s) importé(s)",
            )
        }
    }

    // ---------- Simulation ----------
    /** Renvoie un message d'erreur si la simulation ne peut pas démarrer. */
    fun start(context: Context): String? {
        refreshMockStatus()
        val s = _ui.value
        val pts = s.simulatedPoints
        if (s.mode == Mode.ROUTE && pts.size < 2) return "Ajoutez au moins 2 points au trajet (touchez la carte)."
        if (!s.mockAppSelected) return "MOCK_NOT_SELECTED"
        if (!LocationManagerCompat.isLocationEnabled(lm)) return "La localisation du téléphone est désactivée : activez-la dans les réglages rapides."
        SimulationBus.clearError()
        MockLocationService.start(context, pts, s.speedMps, s.loop, s.accuracy)
        return null
    }

    fun stop(context: Context) = MockLocationService.stop(context)

    // ---------- Mode développeur : relecture de la position ----------
    private val lm get() = getApplication<Application>().getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val listener = LocationListener { loc -> onReadback(loc) }
    private var listening = false

    @SuppressLint("MissingPermission")
    fun setDevMode(enabled: Boolean, hasPermission: Boolean) {
        _ui.update { it.copy(devMode = enabled) }
        if (enabled && hasPermission && !listening) {
            runCatching {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, listener, Looper.getMainLooper())
                listening = true
            }.onFailure { e -> _ui.update { it.copy(message = "Lecture GPS impossible : ${e.message}") } }
        } else if (!enabled && listening) {
            lm.removeUpdates(listener)
            listening = false
        }
    }

    private fun onReadback(loc: Location) {
        val mock = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) loc.isMock else {
            @Suppress("DEPRECATION") loc.isFromMockProvider
        }
        _ui.update {
            it.copy(
                readback = Readback(
                    loc.provider ?: "?",
                    GeoPoint(loc.latitude.coerceIn(-90.0, 90.0), loc.longitude.coerceIn(-180.0, 180.0), loc.altitude),
                    loc.accuracy, mock, System.currentTimeMillis(),
                )
            )
        }
    }

    override fun onCleared() {
        if (listening) lm.removeUpdates(listener)
        super.onCleared()
    }
}
