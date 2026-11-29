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
    content: @Composable () -> Unit
) {
    val isDark = when (themeMode) {
        "light" -> false
        "dark" -> true
        else -> isSystemInDarkTheme()
    }

    val accent = when (accentColor) {
        "sage" -> if (isDark) Color(0xFF4E9F76) else Color(0xFF367B58)
        "copper" -> if (isDark) Color(0xFFC86D4B) else Color(0xFFA85233)
        "slate" -> if (isDark) Color(0xFF6894C8) else Color(0xFF3C699E)
        else -> if (isDark) Color(0xFFD98B3A) else Color(0xFFB86C1F)
    }

    val scheme = if (isDark) {
        darkColorScheme(
            primary = accent,
            onPrimary = Color(0xFF121210),
            background = Color(0xFF121210),
            onBackground = Color(0xFFECEAE4),
            surface = Color(0xFF191917),
            onSurface = Color(0xFFECEAE4),
            surfaceVariant = Color(0xFF22221F),
            onSurfaceVariant = Color(0xFFA8A49C),
            outline = Color(0x28ECEAE4)
        )
    } else {
        lightColorScheme(
            primary = accent,
            onPrimary = Color.White,
            background = Color(0xFFF6F5F1),
            onBackground = Color(0xFF181816),
            surface = Color.White,
            onSurface = Color(0xFF181816),
            surfaceVariant = Color(0xFFECEAE3),
            onSurfaceVariant = Color(0xFF5C5A54),
            outline = Color(0x28181816)
        )
    }

    MaterialTheme(
        colorScheme = scheme,
        content = content
    )
}
