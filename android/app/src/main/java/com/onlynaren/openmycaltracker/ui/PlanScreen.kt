package com.onlynaren.openmycaltracker.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.onlynaren.openmycaltracker.data.PlanConfig
import com.onlynaren.openmycaltracker.data.WeightEntry
import com.onlynaren.openmycaltracker.engine.computeBaselineExpenditure
import com.onlynaren.openmycaltracker.engine.computeMacroTargets
import com.onlynaren.openmycaltracker.engine.computeTrendWeights
import com.onlynaren.openmycaltracker.engine.parsePlanText
import kotlin.math.roundToInt

@Composable
fun PlanScreen(
    plan: PlanConfig,
    weights: List<WeightEntry>,
    onUpdatePlan: (PlanConfig) -> Unit,
    onRunCheckIn: () -> Unit
) {
    val view = LocalView.current
    val trend = remember(weights) { computeTrendWeights(weights) }
    val refWeight = trend.lastOrNull()?.trendKg ?: (plan.goalWeightKg + 2.0)

    var ageText by remember(plan.profile.age) { mutableStateOf(plan.profile.age.toString()) }
    var heightText by remember(plan.profile.heightCm) { mutableStateOf(plan.profile.heightCm.toString()) }
    var goalWeightText by remember(plan.goalWeightKg) { mutableStateOf(plan.goalWeightKg.toString()) }
    var aiPlanText by remember { mutableStateOf("") }
    var aiPlanStatus by remember { mutableStateOf<String?>(null) }

    fun recalc(updated: PlanConfig) {
        val exp = computeBaselineExpenditure(updated.profile, refWeight)
        onUpdatePlan(computeMacroTargets(exp, updated, refWeight))
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Plan", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Medium)
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("Daily target", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("${plan.targetCalories} kcal", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Medium)
                        Text("${plan.targetProtein}P · ${plan.targetFat}F · ${plan.targetCarbs}C", style = MaterialTheme.typography.bodySmall)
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
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Paste AI workout & diet plan", style = MaterialTheme.typography.titleSmall)
                    OutlinedTextField(
                        value = aiPlanText,
                        onValueChange = { aiPlanText = it; aiPlanStatus = null },
                        placeholder = { Text("e.g. Fat loss to 66 kg, 1900 kcal, 140g protein, strength") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (aiPlanStatus != null) {
                        Text(aiPlanStatus!!, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                    Button(
                        onClick = {
                            val parsed = parsePlanText(aiPlanText)
                            val nextProfile = plan.profile.copy(
                                workoutType = parsed.workoutType ?: plan.profile.workoutType
                            )
                            val nextKcal = parsed.targetCalories ?: plan.targetCalories
                            val nextP = parsed.targetProtein ?: plan.targetProtein
                            val nextF = parsed.targetFat ?: plan.targetFat
                            val nextC = parsed.targetCarbs ?: ((nextKcal - nextP * 4 - nextF * 9).coerceAtLeast(0) / 4.0).roundToInt()
                            onUpdatePlan(
                                plan.copy(
                                    goalType = parsed.goalType ?: plan.goalType,
                                    goalWeightKg = parsed.goalWeightKg ?: plan.goalWeightKg,
                                    targetCalories = nextKcal,
                                    targetProtein = nextP,
                                    targetFat = nextF,
                                    targetCarbs = nextC,
                                    style = if (parsed.targetProtein != null) "manual" else plan.style,
                                    profile = nextProfile
                                )
                            )
                            performActionHaptic(view)
                            aiPlanStatus = "Applied plan targets"
                        },
                        modifier = Modifier.minTouchTarget()
                    ) {
                        Text("Apply plan")
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Goal", style = MaterialTheme.typography.titleSmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("lose" to "Lose", "maintain" to "Maintain", "gain" to "Gain").forEach { (g, label) ->
                            FilterChip(
                                selected = plan.goalType == g,
                                onClick = {
                                    val rate = when (g) {
                                        "lose" -> -0.35
                                        "gain" -> 0.25
                                        else -> 0.0
                                    }
                                    recalc(plan.copy(goalType = g, rateKgPerWeek = rate))
                                    performActionHaptic(view)
                                },
                                label = { Text(label) },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }

                    OutlinedTextField(
                        value = goalWeightText,
                        onValueChange = { raw ->
                            goalWeightText = raw
                            val n = raw.toDoubleOrNull()
                            if (n != null && n in 35.0..300.0) {
                                recalc(plan.copy(goalWeightKg = n))
                            }
                        },
                        label = { Text("Goal weight (kg)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (plan.goalType != "maintain") {
                        Text(
                            "Rate: ${"%.2f".format(plan.rateKgPerWeek)} kg / week",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        val range = if (plan.goalType == "lose") -0.8f..-0.1f else 0.1f..0.6f
                        Slider(
                            value = plan.rateKgPerWeek.toFloat().coerceIn(range.start, range.endInclusive),
                            onValueChange = { recalc(plan.copy(rateKgPerWeek = it.toDouble())) },
                            valueRange = range
                        )
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Profile", style = MaterialTheme.typography.titleSmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("male" to "Male", "female" to "Female").forEach { (s, label) ->
                            FilterChip(
                                selected = plan.profile.sex == s,
                                onClick = {
                                    recalc(plan.copy(profile = plan.profile.copy(sex = s)))
                                    performActionHaptic(view)
                                },
                                label = { Text(label) },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = ageText,
                            onValueChange = { raw ->
                                ageText = raw
                                val n = raw.toIntOrNull()
                                if (n != null && n in 13..95) {
                                    recalc(plan.copy(profile = plan.profile.copy(age = n)))
                                }
                            },
                            label = { Text("Age (yrs)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = heightText,
                            onValueChange = { raw ->
                                heightText = raw
                                val n = raw.toIntOrNull()
                                if (n != null && n in 110..230) {
                                    recalc(plan.copy(profile = plan.profile.copy(heightCm = n)))
                                }
                            },
                            label = { Text("Height (cm)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}
