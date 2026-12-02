package com.onlynaren.openmycaltracker.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.onlynaren.openmycaltracker.data.FoodItem
import com.onlynaren.openmycaltracker.data.LogEntry
import com.onlynaren.openmycaltracker.engine.scaleMacros
import com.onlynaren.openmycaltracker.engine.searchFoods
import kotlin.math.max
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickLogSheet(
    foods: List<FoodItem>,
    selectedDate: String,
    initialHour: Int,
    onDismiss: () -> Unit,
    onLogEntry: (LogEntry) -> Unit
) {
    val view = LocalView.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = false)

    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("all") }
    var selectedFood by remember { mutableStateOf<FoodItem?>(null) }
    var gramsText by remember { mutableStateOf("100") }
    var prepStyle by remember { mutableStateOf("standard") }
    var statusText by remember { mutableStateOf<String?>(null) }

    val results = remember(foods, query, category) { searchFoods(foods, query, category) }
    val categories = remember {
        listOf(
            "all" to "All",
            "south_breakfast" to "Breakfast",
            "south_sides" to "Sides",
            "rice_meals" to "Rice/Meals",
            "pan_indian" to "Pan-Indian",
            "fast_food" to "Fast Food",
            "snacks_beverages" to "Snacks",
            "staples_protein" to "Protein"
        )
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        val food = selectedFood
        if (food != null) {
            val grams = max(1.0, gramsText.toDoubleOrNull() ?: food.gramsPerUnit)
            val qty = grams / max(1.0, food.gramsPerUnit)
            val scaled = scaleMacros(food, qty, prepStyle)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                TextButton(
                    onClick = { selectedFood = null },
                    modifier = Modifier.minTouchTarget()
                ) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = null)
                    Text(" Back to search")
                }

                Text(food.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Medium)
                Text(
                    "Base serving: ${food.unitLabel} (${food.gramsPerUnit.roundToInt()}g)",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedTextField(
                    value = gramsText,
                    onValueChange = { gramsText = it },
                    label = { Text("Grams (g)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf(50, 100, 150, 200).forEach { g ->
                        FilterChip(
                            selected = gramsText == g.toString(),
                            onClick = { gramsText = g.toString() },
                            label = { Text("${g}g") },
                            modifier = Modifier.minTouchTarget()
                        )
                    }
                }

                if (food.prepScalable) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("home" to "Home", "standard" to "Standard", "restaurant" to "Hotel").forEach { (id, label) ->
                            FilterChip(
                                selected = prepStyle == id,
                                onClick = { prepStyle = id },
                                label = { Text(label) },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }
                }

                Text(
                    "${scaled.kcal} kcal · ${scaled.protein.roundToInt()}P ${scaled.fat.roundToInt()}F ${scaled.carbs.roundToInt()}C",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Medium
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            onLogEntry(
                                LogEntry(
                                    id = "log_${System.currentTimeMillis()}",
                                    date = selectedDate,
                                    hour = initialHour,
                                    foodId = food.id,
                                    name = food.name,
                                    unitLabel = "${grams.roundToInt()}g",
                                    quantity = 1.0,
                                    prepStyle = prepStyle,
                                    kcal = scaled.kcal,
                                    protein = scaled.protein,
                                    carbs = scaled.carbs,
                                    fat = scaled.fat,
                                    fiber = scaled.fiber,
                                    createdAt = System.currentTimeMillis()
                                )
                            )
                            performActionHaptic(view)
                            statusText = "Added ${food.name}"
                            selectedFood = null
                        },
                        modifier = Modifier.minTouchTarget()
                    ) {
                        Text("Add & more")
                    }

                    Button(
                        onClick = {
                            onLogEntry(
                                LogEntry(
                                    id = "log_${System.currentTimeMillis()}",
                                    date = selectedDate,
                                    hour = initialHour,
                                    foodId = food.id,
                                    name = food.name,
                                    unitLabel = "${grams.roundToInt()}g",
                                    quantity = 1.0,
                                    prepStyle = prepStyle,
                                    kcal = scaled.kcal,
                                    protein = scaled.protein,
                                    carbs = scaled.carbs,
                                    fat = scaled.fat,
                                    fiber = scaled.fiber,
                                    createdAt = System.currentTimeMillis()
                                )
                            )
                            performActionHaptic(view)
                            onDismiss()
                        },
                        modifier = Modifier
                            .weight(1f)
                            .minTouchTarget()
                    ) {
                        Text("Log ${scaled.kcal} kcal")
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        } else {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 560.dp)
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (statusText != null) {
                    Text(
                        text = statusText!!,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search idli, dosa, sambar, biryani") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    categories.forEach { (id, label) ->
                        FilterChip(
                            selected = category == id,
                            onClick = { category = id },
                            label = { Text(label) },
                            modifier = Modifier.minTouchTarget()
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    items(results, key = { it.id }) { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .minTouchTarget()
                                .clickable {
                                    selectedFood = item
                                    gramsText = item.gramsPerUnit.roundToInt().toString()
                                    prepStyle = "standard"
                                }
                                .padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(item.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                Text(
                                    "${item.unitLabel} · ${item.protein.roundToInt()}P ${item.fat.roundToInt()}F ${item.carbs.roundToInt()}C",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text("${item.kcal}", style = MaterialTheme.typography.titleSmall)
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    }
                }
            }
        }
    }
}
