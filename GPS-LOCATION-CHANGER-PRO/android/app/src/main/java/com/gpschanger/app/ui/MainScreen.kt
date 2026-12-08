@file:OptIn(ExperimentalMaterial3Api::class)

package com.gpschanger.app.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BugReport
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.FileOpen
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Timeline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.gpschanger.core.Geo
import com.gpschanger.core.RouteSimulator
import java.util.Locale
import kotlin.math.roundToInt

private val PanelShape = RoundedCornerShape(24.dp)

private fun Context.hasLocationPermission() =
    ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

private fun f(v: Double, d: Int = 6) = String.format(Locale.US, "%.${d}f", v)

@Composable
fun MainScreen(vm: MainViewModel = viewModel()) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val sim by vm.simulation.collectAsStateWithLifecycle()
    val favorites by vm.favorites.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }

    var showSetup by rememberSaveable { mutableStateOf(false) }
    var showFavorites by rememberSaveable { mutableStateOf(false) }
    var showDev by rememberSaveable { mutableStateOf(false) }
    var showAddFavorite by rememberSaveable { mutableStateOf(false) }
    var startAfterPermission by remember { mutableStateOf(false) }

    fun tryStart() {
        when (val err = vm.start(context)) {
            null -> Unit
            "MOCK_NOT_SELECTED" -> showSetup = true
            else -> vm.onMessage(err)
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        val granted = res[Manifest.permission.ACCESS_FINE_LOCATION] == true
        if (granted && startAfterPermission) tryStart()
        if (granted && ui.devMode) vm.setDevMode(true, true)
        if (!granted) vm.onMessage("La permission de localisation est nécessaire pour la simulation.")
        startAfterPermission = false
    }
    fun requestPermissions(thenStart: Boolean) {
        startAfterPermission = thenStart
        val perms = buildList {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(perms.toTypedArray())
    }

    val gpxLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        val text = runCatching {
            context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
        }.getOrNull()
        if (text != null) vm.importGpx(text) else vm.onMessage("Impossible de lire ce fichier")
    }

    // Revenir des Options pour les développeurs => revérifier la configuration.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) vm.refreshMockStatus() }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs) }
    }

    LaunchedEffect(ui.message) {
        ui.message?.let { snackbar.showSnackbar(it); vm.dismissMessage() }
    }
    LaunchedEffect(sim.error) {
        sim.error?.let { showSetup = true }
    }

    Box(Modifier.fillMaxSize().background(Palette.Bg)) {
        OsmMap(
            modifier = Modifier.fillMaxSize(),
            points = if (ui.mode == Mode.POINT) listOf(ui.target) else ui.route,
            isRoute = ui.mode == Mode.ROUTE,
            livePoint = if (sim.running) sim.sample?.point else null,
            camera = ui.camera,
            onTap = vm::onMapTap,
            onPointMoved = vm::movePoint,
        )

        // ---------- Haut : recherche + raccourcis ----------
        Column(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            SearchBox(
                query = ui.query,
                searching = ui.searching,
                onQueryChange = vm::onQueryChange,
                onSearch = vm::search,
            )
            AnimatedVisibility(ui.results.isNotEmpty(), enter = fadeIn() + expandVertically(), exit = fadeOut() + shrinkVertically()) {
                Column(
                    Modifier.padding(top = 6.dp).fillMaxWidth().heightIn(max = 280.dp)
                        .clip(RoundedCornerShape(18.dp)).background(Palette.Panel)
                        .border(1.dp, Palette.Stroke, RoundedCornerShape(18.dp))
                ) {
                    LazyColumn {
                        items(ui.results) { r ->
                            Row(
                                Modifier.fillMaxWidth().clickable { vm.pickResult(r) }.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Filled.Place, null, tint = Palette.Accent, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(10.dp))
                                Text(r.label, color = Palette.Text, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            HorizontalDivider(color = Palette.Stroke)
                        }
                    }
                }
            }
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PillButton(Icons.Filled.Star, "Favoris") { showFavorites = true }
                PillButton(Icons.Filled.FileOpen, "GPX") { gpxLauncher.launch(arrayOf("*/*")) }
                PillButton(Icons.Filled.BugReport, "Développeur", highlighted = ui.devMode) {
                    showDev = true
                    if (!ui.devMode) {
                        if (context.hasLocationPermission()) {
                            vm.setDevMode(true, true)
                        } else {
                            vm.setDevMode(true, false)
                            requestPermissions(false)
                        }
                    }
                }
            }
        }

        // ---------- Bas : panneau de contrôle ----------
        Column(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().imePadding().padding(12.dp)
        ) {
            SnackbarHost(snackbar)
            ControlPanel(
                ui = ui,
                running = sim.running,
                sim = sim,
                onMode = vm::setMode,
                onSpeed = vm::setSpeed,
                onLoop = vm::setLoop,
                onUndo = vm::removeLastRoutePoint,
                onClear = vm::clearRoute,
                onFavorite = { showAddFavorite = true },
                onStart = { if (context.hasLocationPermission()) tryStart() else requestPermissions(true) },
                onStop = { vm.stop(context) },
            )
        }
    }

    if (showSetup) SetupDialog(
        error = sim.error,
        onOpenSettings = { openDeveloperOptions(context) },
        onDismiss = { showSetup = false; vm.clearSimulationError() },
    )
    if (showAddFavorite) AddFavoriteDialog(
        onConfirm = { name -> vm.addFavorite(name); showAddFavorite = false },
        onDismiss = { showAddFavorite = false },
    )
    if (showFavorites) ModalBottomSheet(onDismissRequest = { showFavorites = false }, containerColor = Palette.PanelSoft) {
        FavoritesSheet(favorites, onUse = { vm.useFavorite(it); showFavorites = false }, onDelete = vm::deleteFavorite)
    }
    if (showDev) ModalBottomSheet(onDismissRequest = { showDev = false }, containerColor = Palette.PanelSoft) {
        DeveloperSheet(
            ui = ui,
            sim = sim,
            onAltitude = vm::setAltitude,
            onAccuracy = vm::setAccuracy,
            onOpenSettings = { openDeveloperOptions(context) },
            onDisable = { vm.setDevMode(false, false); showDev = false },
        )
    }
}

private fun openDeveloperOptions(context: Context) {
    val intent = Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { context.startActivity(intent) }.onFailure {
        context.startActivity(Intent(Settings.ACTION_DEVICE_INFO_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

// =====================================================================
// Composants
// =====================================================================

@Composable
private fun SearchBox(query: String, searching: Boolean, onQueryChange: (String) -> Unit, onSearch: () -> Unit) {
    val focus = LocalFocusManager.current
    TextField(
        value = query,
        onValueChange = onQueryChange,
        modifier = Modifier.fillMaxWidth().border(1.dp, Palette.Stroke, PanelShape),
        shape = PanelShape,
        singleLine = true,
        placeholder = { Text("Ville, adresse ou « 48.8584, 2.2945 »", color = Palette.Muted) },
        leadingIcon = { Icon(Icons.Filled.Search, null, tint = Palette.Muted) },
        trailingIcon = {
            when {
                searching -> CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = Palette.Accent)
                query.isNotEmpty() -> IconButton(onClick = { onQueryChange("") }) { Icon(Icons.Filled.Close, "Effacer", tint = Palette.Muted) }
            }
        },
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { focus.clearFocus(); onSearch() }),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = Palette.Panel,
            unfocusedContainerColor = Palette.Panel,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
            focusedTextColor = Palette.Text,
            unfocusedTextColor = Palette.Text,
            cursorColor = Palette.Accent,
        ),
    )
}

@Composable
private fun PillButton(icon: ImageVector, label: String, highlighted: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.clip(CircleShape)
            .background(if (highlighted) Palette.Accent.copy(alpha = 0.25f) else Palette.Panel)
            .border(1.dp, if (highlighted) Palette.Accent else Palette.Stroke, CircleShape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = if (highlighted) Palette.Accent else Palette.Text, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, color = Palette.Text, fontSize = 13.sp, fontWeight = FontWeight.Medium)
    }
}

private data class SpeedPreset(val label: String, val mps: Double)
private val presets = listOf(
    SpeedPreset("🚶 Marche", RouteSimulator.WALK),
    SpeedPreset("🏃 Course", RouteSimulator.RUN),
    SpeedPreset("🚲 Vélo", RouteSimulator.BIKE),
    SpeedPreset("🚗 Voiture", RouteSimulator.CAR),
)

@Composable
private fun ControlPanel(
    ui: UiState,
    running: Boolean,
    sim: com.gpschanger.app.sim.SimStatus,
    onMode: (Mode) -> Unit,
    onSpeed: (Double) -> Unit,
    onLoop: (Boolean) -> Unit,
    onUndo: () -> Unit,
    onClear: () -> Unit,
    onFavorite: () -> Unit,
    onStart: () -> Unit,
    onStop: () -> Unit,
) {
    Column(
        Modifier.fillMaxWidth().clip(PanelShape).background(Palette.Panel)
            .border(1.dp, Palette.Stroke, PanelShape).padding(16.dp)
    ) {
        // Statut
        Row(verticalAlignment = Alignment.CenterVertically) {
            StatusDot(running)
            Spacer(Modifier.width(8.dp))
            Text(
                if (running) "Simulation active" else "Simulation arrêtée",
                color = if (running) Palette.Success else Palette.Muted,
                fontWeight = FontWeight.SemiBold, fontSize = 14.sp,
            )
            Spacer(Modifier.weight(1f))
            IconButton(onClick = onFavorite, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Filled.StarBorder, "Ajouter aux favoris", tint = Palette.Warning)
            }
        }

        // Coordonnées
        val shown = if (running) sim.sample?.point else ui.simulatedPoints.firstOrNull()
        Row(Modifier.padding(vertical = 8.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Metric("Latitude", shown?.let { f(it.latitude) } ?: "—")
            Metric("Longitude", shown?.let { f(it.longitude) } ?: "—")
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Metric("Altitude", "${ui.altitude.roundToInt()} m")
            Metric("Précision", "± ${ui.accuracy.roundToInt()} m")
            if (running) Metric("Vitesse", "${((sim.sample?.speedMps ?: 0.0) * 3.6).roundToInt()} km/h")
            else Metric("Mode", if (ui.mode == Mode.POINT) "Point fixe" else "Trajet")
        }
        AnimatedVisibility(running && ui.mode == Mode.ROUTE) {
            LinearProgressIndicator(
                progress = { (sim.sample?.progress ?: 0.0).toFloat() },
                modifier = Modifier.fillMaxWidth().padding(top = 10.dp).clip(CircleShape),
                color = Palette.Cyan, trackColor = Palette.PanelSoft,
            )
        }

        // Réglages (masqués pendant la simulation)
        AnimatedVisibility(!running, enter = fadeIn() + expandVertically(), exit = fadeOut() + shrinkVertically()) {
            Column {
                Spacer(Modifier.height(12.dp))
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                    Mode.entries.forEachIndexed { i, m ->
                        SegmentedButton(
                            selected = ui.mode == m,
                            onClick = { onMode(m) },
                            shape = SegmentedButtonDefaults.itemShape(i, Mode.entries.size),
                            icon = {},
                            colors = SegmentedButtonDefaults.colors(
                                activeContainerColor = Palette.Accent.copy(alpha = 0.3f),
                                activeContentColor = Palette.Text,
                                inactiveContainerColor = Color.Transparent,
                                inactiveContentColor = Palette.Muted,
                            ),
                        ) {
                            Icon(if (m == Mode.POINT) Icons.Filled.Place else Icons.Filled.Timeline, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (m == Mode.POINT) "Point fixe" else "Trajet")
                        }
                    }
                }
                if (ui.mode == Mode.POINT) {
                    Text(
                        "Touchez la carte ou faites glisser le marqueur pour choisir la position.",
                        color = Palette.Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp),
                    )
                } else {
                    RouteSettings(ui, onSpeed, onLoop, onUndo, onClear)
                }
            }
        }

        Spacer(Modifier.height(14.dp))
        StartStopButton(running, onStart, onStop)
    }
}

@Composable
private fun RouteSettings(ui: UiState, onSpeed: (Double) -> Unit, onLoop: (Boolean) -> Unit, onUndo: () -> Unit, onClear: () -> Unit) {
    val dist = ui.route.zipWithNext { a, b -> Geo.distanceMeters(a, b) }.sum()
    val minutes = if (ui.route.size > 1) dist / ui.speedMps / 60 else 0.0
    Column(Modifier.padding(top = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "${ui.route.size} point(s) · ${f(dist / 1000, 2)} km · ${minutes.roundToInt()} min",
                color = Palette.Text, fontSize = 13.sp, modifier = Modifier.weight(1f),
            )
            TextButton(onClick = onUndo, enabled = ui.route.isNotEmpty()) { Text("Annuler") }
            IconButton(onClick = onClear, enabled = ui.route.isNotEmpty()) { Icon(Icons.Filled.Delete, "Vider", tint = Palette.Danger) }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            presets.forEach { p ->
                FilterChip(
                    selected = kotlin.math.abs(ui.speedMps - p.mps) < 0.05,
                    onClick = { onSpeed(p.mps) },
                    label = { Text(p.label, fontSize = 11.sp) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Palette.Accent.copy(alpha = 0.3f),
                        labelColor = Palette.Muted, selectedLabelColor = Palette.Text,
                    ),
                )
            }
        }
        Text("Vitesse : ${(ui.speedMps * 3.6).roundToInt()} km/h", color = Palette.Muted, fontSize = 12.sp)
        Slider(
            value = (ui.speedMps * 3.6).toFloat(),
            onValueChange = { onSpeed(it / 3.6) },
            valueRange = 1f..130f,
            colors = SliderDefaults.colors(thumbColor = Palette.Accent, activeTrackColor = Palette.Accent),
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Boucler le trajet", color = Palette.Text, fontSize = 13.sp, modifier = Modifier.weight(1f))
            Switch(checked = ui.loop, onCheckedChange = onLoop, colors = SwitchDefaults.colors(checkedTrackColor = Palette.Accent))
        }
        if (ui.route.isEmpty()) Text("Touchez la carte pour ajouter des étapes.", color = Palette.Muted, fontSize = 12.sp)
    }
}

@Composable
private fun Metric(label: String, value: String) {
    Column {
        Text(label.uppercase(), color = Palette.Muted, fontSize = 10.sp, letterSpacing = 1.sp)
        Text(value, color = Palette.Text, fontSize = 15.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun StatusDot(running: Boolean) {
    val t = rememberInfiniteTransition(label = "pulse")
    val a by t.animateFloat(0.3f, 1f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "alpha")
    Box(
        Modifier.size(10.dp).alpha(if (running) a else 1f).clip(CircleShape)
            .background(if (running) Palette.Success else Palette.Muted)
    )
}

@Composable
private fun StartStopButton(running: Boolean, onStart: () -> Unit, onStop: () -> Unit) {
    val c1 by animateColorAsState(if (running) Palette.Danger else Palette.Accent, label = "c1")
    val c2 by animateColorAsState(if (running) Color(0xFFB91C1C) else Palette.Cyan, label = "c2")
    Button(
        onClick = if (running) onStop else onStart,
        modifier = Modifier.fillMaxWidth().height(56.dp).clip(RoundedCornerShape(18.dp))
            .background(Brush.horizontalGradient(listOf(c1, c2))),
        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
        shape = RoundedCornerShape(18.dp),
    ) {
        Icon(if (running) Icons.Filled.Stop else Icons.Filled.PlayArrow, null, tint = Color.White)
        Spacer(Modifier.width(8.dp))
        Text(
            if (running) "Arrêter la simulation" else "Démarrer la simulation",
            color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp,
        )
    }
}

@Composable
private fun SetupDialog(error: String?, onOpenSettings: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Palette.PanelSoft,
        title = { Text("Activer la position fictive", color = Palette.Text) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (error != null) Text(error, color = Palette.Warning, fontSize = 13.sp)
                Text("Android n'autorise la simulation qu'à l'application choisie dans les options pour les développeurs :", color = Palette.Text, fontSize = 14.sp)
                Text(
                    "1. Paramètres ▸ À propos du téléphone ▸ touchez 7 fois « Numéro de build ».\n" +
                        "2. Paramètres ▸ Système ▸ Options pour les développeurs.\n" +
                        "3. « Sélectionner une application de position fictive » ▸ GPS Location Changer Pro.\n" +
                        "4. Revenez ici et appuyez sur Démarrer.",
                    color = Palette.Muted, fontSize = 13.sp,
                )
            }
        },
        confirmButton = { Button(onClick = onOpenSettings) { Text("Ouvrir les options") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Fermer") } },
    )
}

@Composable
private fun AddFavoriteDialog(onConfirm: (String) -> Unit, onDismiss: () -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Palette.PanelSoft,
        title = { Text("Nouveau favori", color = Palette.Text) },
        text = {
            OutlinedTextField(value = name, onValueChange = { name = it }, singleLine = true, label = { Text("Nom") })
        },
        confirmButton = { Button(onClick = { onConfirm(name) }) { Text("Enregistrer") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Annuler") } },
    )
}

@Composable
private fun FavoritesSheet(
    favorites: List<com.gpschanger.core.Favorite>,
    onUse: (com.gpschanger.core.Favorite) -> Unit,
    onDelete: (com.gpschanger.core.Favorite) -> Unit,
) {
    Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp)) {
        Text("Favoris", color = Palette.Text, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        if (favorites.isEmpty()) {
            Text("Aucun favori. Utilisez l'étoile du panneau pour enregistrer une position.", color = Palette.Muted)
        }
        LazyColumn {
            items(favorites, key = { it.id }) { fav ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).clickable { onUse(fav) }.padding(vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Filled.Star, null, tint = Palette.Warning)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(fav.name, color = Palette.Text, fontWeight = FontWeight.Medium)
                        Text(fav.point.format(5), color = Palette.Muted, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
                    }
                    IconButton(onClick = { onDelete(fav) }) { Icon(Icons.Filled.Delete, "Supprimer", tint = Palette.Muted) }
                }
            }
        }
    }
}

@Composable
private fun DeveloperSheet(
    ui: UiState,
    sim: com.gpschanger.app.sim.SimStatus,
    onAltitude: (Double) -> Unit,
    onAccuracy: (Float) -> Unit,
    onOpenSettings: () -> Unit,
    onDisable: () -> Unit,
) {
    Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Mode développeur", color = Palette.Text, fontSize = 20.sp, fontWeight = FontWeight.Bold)

        CheckLine("Application de position fictive sélectionnée", ui.mockAppSelected)
        CheckLine("Fournisseurs GPS + réseau de test actifs", sim.running)
        CheckLine("Fused Location Provider (Google) en mode test", sim.fusedActive)
        if (!ui.mockAppSelected) Button(onClick = onOpenSettings) { Text("Ouvrir les options pour les développeurs") }

        HorizontalDivider(color = Palette.Stroke)
        Text("Altitude simulée : ${ui.altitude.roundToInt()} m", color = Palette.Text, fontSize = 13.sp)
        Slider(value = ui.altitude.toFloat(), onValueChange = { onAltitude(it.toDouble()) }, valueRange = -100f..5000f)
        Text("Précision annoncée : ± ${ui.accuracy.roundToInt()} m", color = Palette.Text, fontSize = 13.sp)
        Slider(value = ui.accuracy, onValueChange = onAccuracy, valueRange = 1f..100f)
        Text("Ces réglages s'appliquent au prochain démarrage de la simulation.", color = Palette.Muted, fontSize = 12.sp)

        HorizontalDivider(color = Palette.Stroke)
        Text("Position lue par Android (fournisseur GPS)", color = Palette.Text, fontWeight = FontWeight.SemiBold)
        val rb = ui.readback
        if (rb == null) {
            Text("En attente d'une position… (démarrez la simulation)", color = Palette.Muted, fontSize = 13.sp)
        } else {
            val age = (System.currentTimeMillis() - rb.receivedAt) / 1000
            Text(
                "${f(rb.point.latitude)}, ${f(rb.point.longitude)}\n" +
                    "alt ${rb.point.altitude.roundToInt()} m · ± ${rb.accuracy.roundToInt()} m · il y a ${age}s",
                color = Palette.Text, fontFamily = FontFamily.Monospace, fontSize = 13.sp,
            )
            Text(
                if (rb.isMock) "Marquée comme position de test (isMock = true)" else "Position réelle (isMock = false)",
                color = if (rb.isMock) Palette.Cyan else Palette.Muted, fontSize = 12.sp,
            )
        }
        Text(
            "Note : Android marque toujours ces positions comme « fictives ». " +
                "Les applications peuvent le détecter ; c'est voulu par le système.",
            color = Palette.Muted, fontSize = 11.sp,
        )
        TextButton(onClick = onDisable) { Text("Désactiver le mode développeur") }
    }
}

@Composable
private fun CheckLine(label: String, ok: Boolean) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(if (ok) Palette.Success else Palette.Danger))
        Spacer(Modifier.width(10.dp))
        Text(label, color = Palette.Text, fontSize = 13.sp)
    }
}
