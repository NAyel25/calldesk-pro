package com.gpschanger.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object Palette {
    val Bg = Color(0xFF0B0F17)
    val Panel = Color(0xF2141A24)
    val PanelSoft = Color(0xFF1C2431)
    val Stroke = Color(0x22FFFFFF)
    val Accent = Color(0xFF7C5CFF)
    val Cyan = Color(0xFF22D3EE)
    val Success = Color(0xFF22C55E)
    val Danger = Color(0xFFEF4444)
    val Warning = Color(0xFFF59E0B)
    val Text = Color(0xFFE6EAF2)
    val Muted = Color(0xFF8A94A6)
}

@Composable
fun GpsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Palette.Accent,
            secondary = Palette.Cyan,
            background = Palette.Bg,
            surface = Palette.PanelSoft,
            surfaceContainer = Palette.PanelSoft,
            surfaceContainerHigh = Palette.PanelSoft,
            surfaceContainerLow = Palette.Bg,
            onSurface = Palette.Text,
            onBackground = Palette.Text,
            error = Palette.Danger,
        ),
        typography = Typography(),
        content = content,
    )
}
