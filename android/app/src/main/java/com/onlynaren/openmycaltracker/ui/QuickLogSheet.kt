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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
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
import com.onlynaren.openmycaltracker.engine.parseFoodsFromText
import com.onlynaren.openmycaltracker.engine.parseNutritionText
import com.onlynaren.openmycaltracker.engine.scaleMacros
import com.onlynaren.openmycaltracker.engine.searchFoods
import kotlin.math.max
import kotlin.math.roundToInt

private val DISCRETE_UNIT_RE = Regex(
    """\b(scoop|egg|eggs|piece|pieces|slice|slices|cup|glass|pack|biscuit|biscuits|sandwich|idli|dosa|roti|paratha|vada|samosa|chapati|banana|burger|pizza|pie|roll|wrap|nuggets|fries|wings|puff|bar|can)\b""",
    RegexOption.IGNORE_CASE
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickLogSheet(
    foods: List<FoodItem>,
    logs: List<LogEntry> = emptyList(),
    pinnedFoodIds: List<String> = emptyList(),
    selectedDate: String,
    initialHour: Int,
    onDismiss: () -> Unit,
    onLogEntry: (LogEntry) -> Unit,
    onAddCustomFood: (FoodItem) -> Unit,
    onTogglePinFood: (String) -> Unit = {}
) {
    val view = LocalView.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var mode by remember { mutableStateOf("search") }
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("all") }
    var selectedFood by remember { mutableStateOf<FoodItem?>(null) }
    var portionMode by remember { mutableStateOf("grams") }
    var gramsText by remember { mutableStateOf("100") }
    var qtyText by remember { mutableStateOf("1") }
    var prepStyle by remember { mutableStateOf("standard") }
    var statusText by remember { mutableStateOf<String?>(null) }

    // Quick add & word-parser state
    var qaWords by remember { mutableStateOf("") }
    var qaName by remember { mutableStateOf("") }
    var qaNameManual by remember { mutableStateOf(false) }
    var qaUnit by remember { mutableStateOf("1 serving") }
    var qaGrams by remember { mutableStateOf("100") }
    var qaKcal by remember { mutableStateOf("") }
    var qaP by remember { mutableStateOf("") }
    var qaF by remember { mutableStateOf("") }
    var qaC by remember { mutableStateOf("") }
    var saveToLibrary by remember { mutableStateOf(true) }
    var qaError by remember { mutableStateOf<String?>(null) }

    fun resetQuickAdd() {
        qaWords = ""
        qaName = ""
        qaNameManual = false
        qaUnit = "1 serving"
        qaGrams = "100"
        qaKcal = ""
        qaP = ""
        qaF = ""
        qaC = ""
        qaError = null
    }

    fun applyWords(input: String) {
        qaWords = input
        qaError = null
        val parsed = parseNutritionText(input)
        val hasMacros = parsed.kcal != null || parsed.protein != null || parsed.fat != null || parsed.carbs != null
        if (hasMacros) {
            parsed.kcal?.let { qaKcal = it.toString() }
            parsed.protein?.let { qaP = it.toString() }
            parsed.fat?.let { qaF = it.toString() }
            parsed.carbs?.let { qaC = it.toString() }
            if (parsed.name != null && !qaNameManual) qaName = parsed.name
            parsed.gramsPerUnit?.let { qaGrams = it.toString() }
            parsed.unitLabel?.let { qaUnit = it }
            return
        }
        val fromFoods = parseFoodsFromText(input, foods)
        if (fromFoods != null) {
            qaKcal = fromFoods.kcal.toString()
            qaP = fromFoods.protein.toString()
            qaF = fromFoods.fat.toString()
            qaC = fromFoods.carbs.toString()
            if (!qaNameManual) qaName = fromFoods.name
            qaUnit = fromFoods.unitLabel
            qaGrams = fromFoods.gramsPerUnit.toString()
        }
    }

    val freqCounts = remember(logs) {
        logs.groupingBy { it.foodId }.eachCount()
    }
    val pinnedSet = remember(pinnedFoodIds) { pinnedFoodIds.toSet() }
    val pinnedFoods = remember(foods, pinnedFoodIds, category) {
        val byId = foods.associateBy { it.id }
        pinnedFoodIds.mapNotNull { byId[it] }.filter { category == "all" || it.category == category }
    }
    val results = remember(foods, query, category, freqCounts) {
        searchFoods(foods, query, category, freqCounts)
    }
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
            val unitQty = max(0.25, qtyText.toDoubleOrNull() ?: 1.0)
            val qty = if (portionMode == "grams") grams / max(1.0, food.gramsPerUnit) else unitQty
            val scaled = scaleMacros(food, qty, prepStyle)
            val displayUnit = if (portionMode == "grams") "${grams.roundToInt()}g" else food.unitLabel
            val displayQty = if (portionMode == "grams") 1.0 else unitQty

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

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = portionMode == "grams",
                        onClick = { portionMode = "grams" },
                        label = { Text("Grams (g)") },
                        modifier = Modifier.minTouchTarget()
                    )
                    FilterChip(
                        selected = portionMode == "unit",
                        onClick = { portionMode = "unit" },
                        label = { Text("Unit") },
                        modifier = Modifier.minTouchTarget()
                    )
                }

                if (portionMode == "grams") {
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
                } else {
                    OutlinedTextField(
                        value = qtyText,
                        onValueChange = { qtyText = it },
                        label = { Text("Quantity (${food.unitLabel})") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("0.5", "1", "1.5", "2", "3").forEach { q ->
                            FilterChip(
                                selected = qtyText == q,
                                onClick = { qtyText = q },
                                label = { Text("${q}x") },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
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
                                    unitLabel = displayUnit,
                                    quantity = displayQty,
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
                                    unitLabel = displayUnit,
                                    quantity = displayQty,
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
                    .heightIn(max = 600.dp)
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

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = mode == "search",
                        onClick = { mode = "search" },
                        label = { Text("Search") },
                        modifier = Modifier.minTouchTarget()
                    )
                    FilterChip(
                        selected = mode == "quick",
                        onClick = { mode = "quick" },
                        label = { Text("Quick add") },
                        modifier = Modifier.minTouchTarget()
                    )
                }

                if (mode == "search") {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text("Search idli, dosa, kfc, pizza, burger, choco pie") },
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

                    if (results.isEmpty()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "No match found for \"${query.trim()}\".",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (query.isNotBlank()) {
                                Button(
                                    onClick = {
                                        qaName = query.trim()
                                        qaNameManual = true
                                        saveToLibrary = true
                                        mode = "quick"
                                    },
                                    modifier = Modifier.minTouchTarget()
                                ) {
                                    Text("Quick add \"${query.trim()}\"")
                                }
                            }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            if (query.isBlank() && pinnedFoods.isNotEmpty()) {
                                item(key = "pinned_header") {
                                    Text(
                                        "Pinned",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(vertical = 4.dp)
                                    )
                                }
                                items(pinnedFoods, key = { "pin_${it.id}" }) { item ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .minTouchTarget()
                                            .clickable {
                                                selectedFood = item
                                                val preferUnit = DISCRETE_UNIT_RE.containsMatchIn(item.unitLabel)
                                                portionMode = if (preferUnit) "unit" else "grams"
                                                gramsText = item.gramsPerUnit.roundToInt().toString()
                                                qtyText = "1"
                                                prepStyle = "standard"
                                            }
                                            .padding(vertical = 10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(item.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                            Text(
                                                "${item.unitLabel} · ${item.protein}P ${item.fat}F ${item.carbs}C",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        Text("${item.kcal}", style = MaterialTheme.typography.titleSmall)
                                        TextButton(
                                            onClick = { onTogglePinFood(item.id) },
                                            modifier = Modifier.minTouchTarget()
                                        ) {
                                            Text("★", color = MaterialTheme.colorScheme.primary)
                                        }
                                    }
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                                }
                            }
                            items(results.filter { query.isNotBlank() || it.id !in pinnedSet }, key = { it.id }) { item ->
                                val isPinned = item.id in pinnedSet
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .minTouchTarget()
                                        .clickable {
                                            selectedFood = item
                                            val preferUnit = DISCRETE_UNIT_RE.containsMatchIn(item.unitLabel)
                                            portionMode = if (preferUnit) "unit" else "grams"
                                            gramsText = item.gramsPerUnit.roundToInt().toString()
                                            qtyText = "1"
                                            prepStyle = "standard"
                                        }
                                        .padding(vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        val tag = if (item.isCustom) " · Local" else ""
                                        Text(
                                            "${item.name}$tag",
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.Medium
                                        )
                                        Text(
                                            "${item.unitLabel} · ${item.protein}P ${item.fat}F ${item.carbs}C",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Text("${item.kcal}", style = MaterialTheme.typography.titleSmall)
                                    TextButton(
                                        onClick = { onTogglePinFood(item.id) },
                                        modifier = Modifier.minTouchTarget()
                                    ) {
                                        Text(
                                            if (isPinned) "★" else "☆",
                                            color = if (isPinned) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                            }
                        }
                    }
                } else {
                    val pVal = qaP.toDoubleOrNull() ?: 0.0
                    val fVal = qaF.toDoubleOrNull() ?: 0.0
                    val cVal = qaC.toDoubleOrNull() ?: 0.0
                    val kVal = qaKcal.toDoubleOrNull() ?: 0.0
                    val hasAnyMacro = kVal > 0.0 || pVal > 0.0 || fVal > 0.0 || cVal > 0.0
                    val computedKcal = if (kVal > 0.0) kVal.roundToInt() else (pVal * 4.0 + cVal * 4.0 + fVal * 9.0).roundToInt()
                    val gramsPerUnit = max(1.0, qaGrams.toDoubleOrNull() ?: 100.0)
                    val unitLabel = qaUnit.trim().ifEmpty { "1 serving" }
                    val canSaveLib = qaName.isNotBlank() && hasAnyMacro

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedTextField(
                            value = qaWords,
                            onValueChange = { applyWords(it) },
                            label = { Text("Add with words (auto-fills kcal, P, F, C)") },
                            placeholder = { Text("165 calories, 31 g of protein, 3.6–4 g of fat, and 0 g of carbs") },
                            minLines = 2,
                            maxLines = 4,
                            modifier = Modifier.fillMaxWidth()
                        )

                        OutlinedTextField(
                            value = qaName,
                            onValueChange = {
                                qaName = it
                                qaNameManual = it.isNotBlank()
                            },
                            label = { Text("Meal / food name") },
                            placeholder = { Text("e.g. Chicken Breast, KFC Zinger") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = qaKcal,
                                onValueChange = { qaKcal = it },
                                label = { Text("Calories (kcal)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = qaP,
                                onValueChange = { qaP = it },
                                label = { Text("Protein (g)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = qaF,
                                onValueChange = { qaF = it },
                                label = { Text("Fat (g)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = qaC,
                                onValueChange = { qaC = it },
                                label = { Text("Carbs (g)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { saveToLibrary = !saveToLibrary },
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Checkbox(
                                checked = saveToLibrary,
                                onCheckedChange = { saveToLibrary = it }
                            )
                            Text(
                                "Also save to local food library",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }

                        if (saveToLibrary) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedTextField(
                                    value = qaUnit,
                                    onValueChange = { qaUnit = it },
                                    label = { Text("Serving label") },
                                    singleLine = true,
                                    modifier = Modifier.weight(2f)
                                )
                                OutlinedTextField(
                                    value = qaGrams,
                                    onValueChange = { qaGrams = it },
                                    label = { Text("Grams") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }

                        if (qaError != null) {
                            Text(
                                qaError!!,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    if (!hasAnyMacro) {
                                        qaError = "Enter calories or at least one macro"
                                        return@OutlinedButton
                                    }
                                    if (qaName.isBlank()) {
                                        qaError = "Enter a food name to save to local library"
                                        return@OutlinedButton
                                    }
                                    val custom = FoodItem(
                                        id = "custom_${System.currentTimeMillis()}",
                                        name = qaName.trim(),
                                        category = "pan_indian",
                                        unitLabel = unitLabel,
                                        gramsPerUnit = gramsPerUnit,
                                        kcal = computedKcal,
                                        protein = pVal,
                                        carbs = cVal,
                                        fat = fVal,
                                        isCustom = true
                                    )
                                    onAddCustomFood(custom)
                                    performActionHaptic(view)
                                    statusText = "Saved ${custom.name} ($computedKcal kcal) to local library"
                                    resetQuickAdd()
                                },
                                enabled = canSaveLib,
                                modifier = Modifier.minTouchTarget()
                            ) {
                                Text("Save to local")
                            }

                            Button(
                                onClick = {
                                    if (!hasAnyMacro) {
                                        qaError = "Enter calories or at least one macro"
                                        return@Button
                                    }
                                    val custom = if (saveToLibrary && qaName.isNotBlank()) {
                                        FoodItem(
                                            id = "custom_${System.currentTimeMillis()}",
                                            name = qaName.trim(),
                                            category = "pan_indian",
                                            unitLabel = unitLabel,
                                            gramsPerUnit = gramsPerUnit,
                                            kcal = computedKcal,
                                            protein = pVal,
                                            carbs = cVal,
                                            fat = fVal,
                                            isCustom = true
                                        ).also { onAddCustomFood(it) }
                                    } else null

                                    onLogEntry(
                                        LogEntry(
                                            id = "log_${System.currentTimeMillis()}",
                                            date = selectedDate,
                                            hour = initialHour,
                                            foodId = custom?.id ?: "quick_add",
                                            name = custom?.name ?: qaName.trim().ifEmpty { "Quick Add" },
                                            unitLabel = custom?.unitLabel ?: unitLabel,
                                            quantity = 1.0,
                                            prepStyle = "standard",
                                            kcal = computedKcal,
                                            protein = pVal,
                                            carbs = cVal,
                                            fat = fVal,
                                            createdAt = System.currentTimeMillis()
                                        )
                                    )
                                    performActionHaptic(view)
                                    resetQuickAdd()
                                    onDismiss()
                                },
                                enabled = hasAnyMacro,
                                modifier = Modifier
                                    .weight(1f)
                                    .minTouchTarget()
                            ) {
                                Text(if (saveToLibrary && qaName.isNotBlank()) "Save & log" else "Log quick add")
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }
}
