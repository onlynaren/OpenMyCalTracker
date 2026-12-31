package com.onlynaren.openmycaltracker.ui

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp

fun Modifier.minTouchTarget(): Modifier =
    this.defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)

fun performActionHaptic(view: View, isDestructive: Boolean = false) {
    val constant = when {
        isDestructive && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
            HapticFeedbackConstants.REJECT
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
            HapticFeedbackConstants.CONFIRM
        else -> HapticFeedbackConstants.VIRTUAL_KEY
    }
    view.performHapticFeedback(constant)
}

@Composable
fun OpenMyCalTrackerTheme(
    themeMode: String,
    accentColor: String,
    adaptiveSurfaceTint: Boolean = false,
    content: @Composable () -> Unit
) {
    val isDark = when (themeMode) {
        "light" -> false
        "dark" -> true
        else -> isSystemInDarkTheme()
    }

    val accent = when (accentColor) {
        "sage" -> if (isDark) Color(0xFF6BA37C) else Color(0xFF4E825E)
        "copper" -> if (isDark) Color(0xFFC86D4B) else Color(0xFFA85233)
        "slate" -> if (isDark) Color(0xFF5C8EC4) else Color(0xFF3D6FA3)
        "rose" -> if (isDark) Color(0xFFBD7789) else Color(0xFF965465)
        "plum" -> if (isDark) Color(0xFFA183C4) else Color(0xFF7A5EA0)
        "mint" -> if (isDark) Color(0xFF6EB09C) else Color(0xFF478774)
        "ink" -> if (isDark) Color(0xFFFFFFFF) else Color(0xFF1C1C1E)
        else -> if (isDark) Color(0xFFC8A26A) else Color(0xFF9E7843)
    }

    val onAccent = if (accentColor == "ink") {
        if (isDark) Color.Black else Color.White
    } else {
        if (isDark) Color(0xFF121210) else Color.White
    }

    val baseSurface = if (isDark) Color(0xFF191917) else Color.White
    val baseVariant = if (isDark) Color(0xFF22221F) else Color(0xFFECEAE3)
    val surface = if (adaptiveSurfaceTint) lerp(baseSurface, accent, if (isDark) 0.06f else 0.04f) else baseSurface
    val surfaceVariant = if (adaptiveSurfaceTint) lerp(baseVariant, accent, if (isDark) 0.10f else 0.08f) else baseVariant

    val scheme = if (isDark) {
        darkColorScheme(
            primary = accent,
            onPrimary = onAccent,
            background = Color(0xFF000000),
            onBackground = Color(0xFFFFFFFF),
            surface = surface,
            onSurface = Color(0xFFFFFFFF),
            surfaceVariant = surfaceVariant,
            onSurfaceVariant = Color(0xFF98989F),
            outline = Color(0x28FFFFFF)
        )
    } else {
        lightColorScheme(
            primary = accent,
            onPrimary = onAccent,
            background = Color(0xFFF2F2F7),
            onBackground = Color(0xFF000000),
            surface = surface,
            onSurface = Color(0xFF000000),
            surfaceVariant = surfaceVariant,
            onSurfaceVariant = Color(0xFF6C6C70),
            outline = Color(0x283C3C43)
        )
    }

    MaterialTheme(
        colorScheme = scheme,
        content = content
    )
}
