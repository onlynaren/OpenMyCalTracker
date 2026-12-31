package com.onlynaren.openmycaltracker.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.onlynaren.openmycaltracker.data.AppSettings
import com.onlynaren.openmycaltracker.data.DayMeta
import com.onlynaren.openmycaltracker.data.LogEntry
import com.onlynaren.openmycaltracker.data.PlanConfig
import com.onlynaren.openmycaltracker.data.WeightEntry
import com.onlynaren.openmycaltracker.engine.computeAdaptiveExpenditure
import com.onlynaren.openmycaltracker.engine.computeTrendWeights
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@Composable
fun DashboardScreen(
    logs: List<LogEntry>,
    dayMeta: List<DayMeta>,
    weights: List<WeightEntry>,
    plan: PlanConfig,
    settings: AppSettings,
    onSaveWeight: (Double) -> Unit,
    onRunCheckIn: () -> Unit,
    onOpenLog: () -> Unit,
    onOpenSettings: () -> Unit
) {
    val view = LocalView.current
    val today = remember { LocalDate.now() }
    val todayKey = today.toString()

    val kcalByDate = remember(logs) {
        logs.groupBy { it.date }.mapValues { (_, list) -> list.sumOf { it.kcal } }
    }
    val todayKcal = kcalByDate[todayKey] ?: 0
    val remaining = plan.targetCalories - todayKcal

    val weekDays = remember(today) {
        (6 downTo 0).map { offset -> today.minusDays(offset.toLong()) }
    }
    val trend = remember(weights) { computeTrendWeights(weights) }
    val latestTrend = trend.lastOrNull()
    val (estBurn, validDays, isCalibrated) = remember(logs, dayMeta, weights, plan, todayKey) {
        computeAdaptiveExpenditure(logs, dayMeta, weights, plan, todayKey)
    }

    var showWeighInDialog by remember { mutableStateOf(false) }
    var weightInput by remember { mutableStateOf("") }

    val daysSinceBackup = settings.lastBackupAt?.let {
        ((System.currentTimeMillis() - it) / 86_400_000L).toInt()
    }
    val backupWarning = when {
        logs.size >= 7 && daysSinceBackup == null -> "No backup saved yet — export weekly"
        daysSinceBackup != null && daysSinceBackup >= 30 -> "Last backup was $daysSinceBackup days ago — monthly export overdue"
        daysSinceBackup != null && daysSinceBackup >= 7 -> "Last backup was $daysSinceBackup days ago — weekly export due"
        else -> null
    }

    if (showWeighInDialog) {
        AlertDialog(
            onDismissRequest = { showWeighInDialog = false },
            title = { Text("Log today's weight") },
            text = {
                OutlinedTextField(
                    value = weightInput,
                    onValueChange = { weightInput = it },
                    label = { Text("Weight (kg)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        val w = weightInput.toDoubleOrNull()
                        if (w != null && w in 25.0..300.0) {
                            onSaveWeight((w * 100.0).roundToInt() / 100.0)
                            performActionHaptic(view)
                            weightInput = ""
                            showWeighInDialog = false
                        }
                    },
                    modifier = Modifier.minTouchTarget()
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showWeighInDialog = false },
                    modifier = Modifier.minTouchTarget()
                ) {
                    Text("Cancel")
                }
            }
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${today.month.getDisplayName(TextStyle.SHORT, Locale.getDefault())} ${today.dayOfMonth}",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Medium
                )
                OutlinedButton(
                    onClick = { showWeighInDialog = true },
                    modifier = Modifier.minTouchTarget()
                ) {
                    Text("Log weight")
                }
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isCalibrated) "Weekly check-in ready" else "Building baseline",
                            style = MaterialTheme.typography.titleSmall
                        )
                        Text(
                            text = if (isCalibrated) "Update targets from your 21-day trend"
                            else "$validDays/10 logged days",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Button(
                        onClick = {
                            onRunCheckIn()
                            performActionHaptic(view)
                        },
                        modifier = Modifier.minTouchTarget()
                    ) {
                        Text("Check in")
                    }
                }
            }
        }

        item {
            Card(
                onClick = onOpenLog,
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    val primary = MaterialTheme.colorScheme.primary
                    val track = MaterialTheme.colorScheme.outline
                    val pct = if (plan.targetCalories > 0) {
                        min(1f, max(0f, todayKcal.toFloat() / plan.targetCalories))
                    } else 0f

                    Canvas(modifier = Modifier.size(64.dp)) {
                        val stroke = 6.dp.toPx()
                        drawArc(
                            color = track,
                            startAngle = 0f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = stroke)
                        )
                        drawArc(
                            color = primary,
                            startAngle = -90f,
                            sweepAngle = 360f * pct,
                            useCenter = false,
                            style = Stroke(width = stroke, cap = StrokeCap.Round)
                        )
                    }

                    Column {
                        Text(
                            text = "Today's intake",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = "$todayKcal / ${plan.targetCalories} kcal",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = if (remaining >= 0) "$remaining kcal remaining"
                            else "${-remaining} kcal over target",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("This week", style = MaterialTheme.typography.titleSmall)
                        Text(
                            "Target ${plan.targetCalories}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    val primary = MaterialTheme.colorScheme.primary
                    val muted = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
                    val empty = MaterialTheme.colorScheme.surfaceVariant
                    val values = weekDays.map { kcalByDate[it.toString()] ?: 0 }
                    val maxVal = max(plan.targetCalories * 1.15f, (values.maxOrNull() ?: 100).toFloat())

                    Canvas(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(100.dp)
                    ) {
                        val barCount = values.size
                        val slotW = size.width / barCount
                        val barW = min(20.dp.toPx(), slotW * 0.45f)
                        values.forEachIndexed { idx, kcal ->
                            val frac = if (kcal == 0) 0.04f else min(1f, kcal / maxVal)
                            val h = size.height * frac
                            val x = idx * slotW + (slotW - barW) / 2f
                            drawRoundRect(
                                color = when {
                                    kcal == 0 -> empty
                                    idx == barCount - 1 -> primary
                                    else -> muted
                                },
                                topLeft = Offset(x, size.height - h),
                                size = Size(barW, h),
                                cornerRadius = CornerRadius(4.dp.toPx(), 4.dp.toPx())
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Row(modifier = Modifier.fillMaxWidth()) {
                        weekDays.forEach { d ->
                            Text(
                                text = d.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.getDefault()),
                                style = MaterialTheme.typography.labelSmall,
                                color = if (d == today) MaterialTheme.colorScheme.onSurface
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f),
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                            )
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    modifier = Modifier.weight(1f),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "Expenditure",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            "$estBurn kcal",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
                Card(
                    modifier = Modifier.weight(1f),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    val sparkValues = remember(settings.startWeightKg, trend) {
                        buildList {
                            settings.startWeightKg?.let { add(it) }
                            addAll(trend.takeLast(10).map { it.trendKg })
                        }
                    }
                    val sparkAccent = MaterialTheme.colorScheme.primary
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "Weight trend",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            latestTrend?.let { "${"%.1f".format(it.trendKg)} kg" } ?: "—",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Medium
                        )
                        if (sparkValues.size >= 2) {
                            Spacer(Modifier.height(6.dp))
                            Canvas(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(22.dp)
                            ) {
                                val minV = (sparkValues.minOrNull() ?: 0.0) - 0.3
                                val maxV = (sparkValues.maxOrNull() ?: 1.0) + 0.3
                                val span = max(0.5, maxV - minV)
                                val pts = sparkValues.mapIndexed { i, v ->
                                    val x = (i.toFloat() / (sparkValues.size - 1)) * size.width
                                    val y = size.height - 3.dp.toPx() - (((v - minV) / span).toFloat() * (size.height - 6.dp.toPx()))
                                    Offset(x, y)
                                }
                                for (i in 0 until pts.size - 1) {
                                    drawLine(sparkAccent, pts[i], pts[i + 1], strokeWidth = 2.dp.toPx(), cap = StrokeCap.Round)
                                }
                                drawCircle(sparkAccent, radius = 3.dp.toPx(), center = pts.last())
                            }
                        }
                    }
                }
            }
        }

        item {
            val last7Kcal = weekDays.sumOf { kcalByDate[it.toString()] ?: 0 }
            val loggedDays7 = weekDays.count { (kcalByDate[it.toString()] ?: 0) > 0 }
            val bankDelta = if (loggedDays7 > 0) last7Kcal - plan.targetCalories * loggedDays7 else 0
            val todayMeta = dayMeta.find { it.date == todayKey }
            val waterMl = todayMeta?.waterMl ?: 0
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Weekly bank (${loggedDays7}d)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            if (loggedDays7 > 0) "${if (bankDelta > 0) "+" else ""}$bankDelta kcal vs target" else "No recent logs",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium
                        )
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Today's water", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(
                            "${"%.2f".format(waterMl / 1000.0)} / ${"%.1f".format(settings.waterGoalMl / 1000.0)} L",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
        }

        if (backupWarning != null) {
            item {
                Card(
                    onClick = onOpenSettings,
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = backupWarning,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = "Export",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }
    }
}
