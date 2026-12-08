package com.gpschanger.app.ui

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.gpschanger.core.GeoPoint
import org.osmdroid.events.MapEventsReceiver
import org.osmdroid.tileprovider.tilesource.XYTileSource
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.CopyrightOverlay
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import org.osmdroid.util.GeoPoint as OsmPoint

/** Fond de carte sombre (CARTO Dark Matter, données © OpenStreetMap). */
private val DarkTiles = XYTileSource(
    "CartoDark", 2, 19, 256, ".png",
    arrayOf(
        "https://a.basemaps.cartocdn.com/dark_all/",
        "https://b.basemaps.cartocdn.com/dark_all/",
        "https://c.basemaps.cartocdn.com/dark_all/",
    ),
    "© OpenStreetMap contributors © CARTO",
)

private fun GeoPoint.osm() = OsmPoint(latitude, longitude)
private fun OsmPoint.core() = GeoPoint(latitude.coerceIn(-90.0, 90.0), longitude.coerceIn(-180.0, 180.0))

private fun dot(sizePx: Int, fill: Int, stroke: Int = Color.WHITE, strokePx: Int = 4) =
    GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(fill)
        setStroke(strokePx, stroke)
        setSize(sizePx, sizePx)
        setBounds(0, 0, sizePx, sizePx)
    }

/** Ce qui est actuellement dessiné, pour ne reconstruire les marqueurs que si nécessaire. */
private class Drawn(var key: Any? = null, val pointMarkers: MutableList<Marker> = mutableListOf())

@Composable
fun OsmMap(
    modifier: Modifier,
    points: List<GeoPoint>,
    isRoute: Boolean,
    livePoint: GeoPoint?,
    camera: CameraRequest?,
    onTap: (GeoPoint) -> Unit,
    onPointMoved: (index: Int, GeoPoint) -> Unit,
) {
    val context = LocalContext.current
    val density = LocalDensity.current
    val tap by rememberUpdatedState(onTap)
    val moved by rememberUpdatedState(onPointMoved)
    val px = { dp: Int -> with(density) { dp * this.density }.toInt() }

    val drawn = remember { Drawn() }

    val map = remember {
        MapView(context).apply {
            setTileSource(DarkTiles)
            setMultiTouchControls(true)
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            isTilesScaledToDpi = true
            minZoomLevel = 2.0
            maxZoomLevel = 19.0
            isVerticalMapRepetitionEnabled = false
            controller.setZoom(15.0)
            overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: OsmPoint): Boolean { tap(p.core()); return true }
                override fun longPressHelper(p: OsmPoint): Boolean { tap(p.core()); return true }
            }))
            overlays.add(CopyrightOverlay(context).apply { setTextColor(Color.parseColor("#80FFFFFF")) })
        }
    }
    val route = remember(map) {
        Polyline(map).apply {
            outlinePaint.color = Color.parseColor("#7C5CFF")
            outlinePaint.strokeWidth = px(4).toFloat()
            outlinePaint.isAntiAlias = true
            infoWindow = null
            setOnClickListener { _, _, _ -> false } // laisse passer les touches vers la carte
            map.overlays.add(this)
        }
    }
    val live = remember(map) { Marker(map) }

    // Cycle de vie de la carte (téléchargement des tuiles, capteurs).
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val obs = LifecycleEventObserver { _, e ->
            when (e) {
                Lifecycle.Event.ON_RESUME -> map.onResume()
                Lifecycle.Event.ON_PAUSE -> map.onPause()
                else -> Unit
            }
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs); map.onDetach() }
    }

    LaunchedEffect(camera?.id) {
        camera ?: return@LaunchedEffect
        if (camera.zoom != null) map.controller.animateTo(camera.point.osm(), camera.zoom, 700L)
        else map.controller.animateTo(camera.point.osm())
    }

    AndroidView(modifier = modifier, factory = { map }, update = { mv ->
        val key = points to isRoute
        if (drawn.key != key) {
            drawn.pointMarkers.forEach { mv.overlays.remove(it) }
            drawn.pointMarkers.clear()
            points.forEachIndexed { i, p ->
                val color = when {
                    !isRoute -> Color.parseColor("#7C5CFF")
                    i == 0 -> Color.parseColor("#22C55E")
                    i == points.lastIndex -> Color.parseColor("#EF4444")
                    else -> Color.parseColor("#22D3EE")
                }
                val m = Marker(mv).apply {
                    position = p.osm()
                    icon = dot(px(if (isRoute) 18 else 26), color, strokePx = px(3))
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                    infoWindow = null
                    isDraggable = true
                    setOnMarkerClickListener { _, _ -> true }
                    setOnMarkerDragListener(object : Marker.OnMarkerDragListener {
                        override fun onMarkerDrag(marker: Marker) = Unit
                        override fun onMarkerDragStart(marker: Marker) = Unit
                        override fun onMarkerDragEnd(marker: Marker) {
                            moved(if (isRoute) i else -1, marker.position.core())
                        }
                    })
                }
                drawn.pointMarkers += m
                mv.overlays.add(m)
            }
            route.setPoints(if (isRoute) points.map { it.osm() } else emptyList())
            drawn.key = key
        }

        // Marqueur de la position simulée en cours (point lumineux cyan).
        mv.overlays.remove(live)
        if (livePoint != null) {
            live.position = livePoint.osm()
            live.icon = dot(px(16), Color.parseColor("#22D3EE"), Color.parseColor("#0B0F17"), px(3))
            live.setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            live.infoWindow = null
            live.setOnMarkerClickListener { _, _ -> true }
            mv.overlays.add(live)
        }
        mv.invalidate()
    })
}
