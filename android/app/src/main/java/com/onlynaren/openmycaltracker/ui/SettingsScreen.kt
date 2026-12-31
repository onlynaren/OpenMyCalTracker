package com.onlynaren.openmycaltracker.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.onlynaren.openmycaltracker.data.AppSettings
import com.onlynaren.openmycaltracker.data.FoodItem
import com.onlynaren.openmycaltracker.data.PlanConfig
import com.onlynaren.openmycaltracker.engine.parseNutritionText
import java.time.LocalDate
import kotlin.math.max
import kotlin.math.roundToInt

@Composable
fun SettingsScreen(
    settings: AppSettings,
    plan: PlanConfig,
    customFoods: List<FoodItem>,
    onAddCustomFood: (FoodItem) -> Unit,
    onDeleteCustomFood: (String) -> Unit,
    onUpdateSettings: (AppSettings) -> Unit,
    onUpdatePlan: (PlanConfig) -> Unit,
    onExportJson: () -> String,
    onImportJson: (String) -> Boolean
) {
    val context = LocalContext.current
    val view = LocalView.current
    var statusText by remember { mutableStateOf<String?>(null) }
    var startWeightText by remember(settings.startWeightKg) {
        mutableStateOf(settings.startWeightKg?.toString() ?: "")
    }

    // Custom food builder state
    var editingFoodId by remember { mutableStateOf<String?>(null) }
    var cfWords by remember { mutableStateOf("") }
    var cfName by remember { mutableStateOf("") }
    var cfNameManual by remember { mutableStateOf(false) }
    var cfUnit by remember { mutableStateOf("1 serving") }
    var cfGrams by remember { mutableStateOf("100") }
    var cfKcal by remember { mutableStateOf("") }
    var cfP by remember { mutableStateOf("") }
    var cfF by remember { mutableStateOf("") }
    var cfC by remember { mutableStateOf("") }

    fun resetCustomFoodForm() {
        editingFoodId = null
        cfWords = ""
        cfName = ""
        cfNameManual = false
        cfUnit = "1 serving"
        cfGrams = "100"
        cfKcal = ""
        cfP = ""
        cfF = ""
        cfC = ""
    }

    fun applyCfWords(input: String) {
        cfWords = input
        val parsed = parseNutritionText(input)
        parsed.kcal?.let { cfKcal = it.toString() }
        parsed.protein?.let { cfP = it.toString() }
        parsed.fat?.let { cfF = it.toString() }
        parsed.carbs?.let { cfC = it.toString() }
        if (parsed.name != null && !cfNameManual) cfName = parsed.name
        parsed.gramsPerUnit?.let { cfGrams = it.toString() }
        parsed.unitLabel?.let { cfUnit = it }
    }

    val exportLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(onExportJson().toByteArray(Charsets.UTF_8))
                }
                onUpdateSettings(settings.copy(lastBackupAt = System.currentTimeMillis()))
                performActionHaptic(view)
                statusText = "Backup exported"
            }.onFailure {
                statusText = "Export failed"
            }
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            runCatching {
                val text = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: ""
                if (onImportJson(text)) {
                    performActionHaptic(view)
                    statusText = "Backup imported"
                } else {
                    statusText = "Invalid backup file"
                }
            }.onFailure {
                statusText = "Import failed"
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Medium)
        }

        if (statusText != null) {
            item {
                Text(statusText!!, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Appearance", style = MaterialTheme.typography.titleSmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("dark" to "Dark", "light" to "Light", "system" to "System").forEach { (id, label) ->
                            FilterChip(
                                selected = settings.themeMode == id,
                                onClick = { onUpdateSettings(settings.copy(themeMode = id)) },
                                label = { Text(label) },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(
                            "amber" to "Sand",
                            "sage" to "Sage",
                            "copper" to "Copper",
                            "slate" to "Steel",
                            "rose" to "Rose",
                            "plum" to "Plum",
                            "mint" to "Mint",
                            "ink" to "Ink"
                        ).forEach { (id, label) ->
                            FilterChip(
                                selected = settings.accentColor == id,
                                onClick = { onUpdateSettings(settings.copy(accentColor = id)) },
                                label = { Text(label) },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = settings.adaptiveSurfaceTint,
                            onClick = {
                                onUpdateSettings(settings.copy(adaptiveSurfaceTint = !settings.adaptiveSurfaceTint))
                            },
                            label = { Text("Tint surfaces") },
                            modifier = Modifier.minTouchTarget()
                        )
                        FilterChip(
                            selected = settings.goalReactiveAccent,
                            onClick = {
                                onUpdateSettings(settings.copy(goalReactiveAccent = !settings.goalReactiveAccent))
                            },
                            label = { Text("Goal-reactive") },
                            modifier = Modifier.minTouchTarget()
                        )
                    }
                    Text("Daily water goal", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(2000, 2500, 3000, 3500, 4000).forEach { ml ->
                            FilterChip(
                                selected = settings.waterGoalMl == ml,
                                onClick = { onUpdateSettings(settings.copy(waterGoalMl = ml)) },
                                label = { Text("${"%.1f".format(ml / 1000.0)} L") },
                                modifier = Modifier.minTouchTarget()
                            )
                        }
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Starting state", style = MaterialTheme.typography.titleSmall)
                    OutlinedTextField(
                        value = startWeightText,
                        onValueChange = { startWeightText = it },
                        label = { Text("Start weight (kg)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            val sw = startWeightText.toDoubleOrNull()
                            if (sw != null && sw in 25.0..300.0) {
                                onUpdateSettings(
                                    settings.copy(
                                        startWeightKg = sw,
                                        startDate = settings.startDate ?: LocalDate.now().toString()
                                    )
                                )
                                performActionHaptic(view)
                                statusText = "Saved starting weight"
                            }
                        },
                        modifier = Modifier.minTouchTarget()
                    ) {
                        Text("Save starting weight")
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Where data stores", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Stored 100% locally in app-private storage (0 permissions, 0 internet access).",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                exportLauncher.launch("openmycaltracker-backup-${LocalDate.now()}.json")
                            },
                            modifier = Modifier
                                .weight(1f)
                                .minTouchTarget()
                        ) {
                            Text("Export JSON")
                        }
                        OutlinedButton(
                            onClick = { importLauncher.launch(arrayOf("application/json", "*/*")) },
                            modifier = Modifier
                                .weight(1f)
                                .minTouchTarget()
                        ) {
                            Text("Import JSON")
                        }
                    }
                }
            }
        }

        item {
            val pVal = cfP.toDoubleOrNull() ?: 0.0
            val fVal = cfF.toDoubleOrNull() ?: 0.0
            val cVal = cfC.toDoubleOrNull() ?: 0.0
            val kVal = cfKcal.toDoubleOrNull() ?: 0.0
            val hasAnyMacro = kVal > 0.0 || pVal > 0.0 || fVal > 0.0 || cVal > 0.0
            val computedKcal = if (kVal > 0.0) kVal.roundToInt() else (pVal * 4.0 + cVal * 4.0 + fVal * 9.0).roundToInt()
            val canSave = cfName.isNotBlank() && hasAnyMacro

            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Add custom food (${customFoods.size} saved)",
                        style = MaterialTheme.typography.titleSmall
                    )
                    OutlinedTextField(
                        value = cfWords,
                        onValueChange = { applyCfWords(it) },
                        label = { Text("Quick fill with words (auto-separates kcal, P, F, C)") },
                        placeholder = { Text("Chicken breast 100g: 165 calories, 31 g protein, 3.6–4 g fat, 0 g carbs") },
                        minLines = 2,
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = cfName,
                        onValueChange = {
                            cfName = it
                            cfNameManual = it.isNotBlank()
                        },
                        label = { Text("Food name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = cfUnit,
                            onValueChange = { cfUnit = it },
                            label = { Text("Serving label") },
                            singleLine = true,
                            modifier = Modifier.weight(2f)
                        )
                        OutlinedTextField(
                            value = cfGrams,
                            onValueChange = { cfGrams = it },
                            label = { Text("Grams") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = cfKcal,
                            onValueChange = { cfKcal = it },
                            label = { Text("kcal") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = cfP,
                            onValueChange = { cfP = it },
                            label = { Text("P (g)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = cfF,
                            onValueChange = { cfF = it },
                            label = { Text("F (g)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = cfC,
                            onValueChange = { cfC = it },
                            label = { Text("C (g)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (editingFoodId != null) {
                            OutlinedButton(
                                onClick = { resetCustomFoodForm() },
                                modifier = Modifier.minTouchTarget()
                            ) {
                                Text("Cancel")
                            }
                        }
                        Button(
                            onClick = {
                                val gramsPerUnit = max(1.0, cfGrams.toDoubleOrNull() ?: 100.0)
                                val isEditing = editingFoodId != null
                                val item = FoodItem(
                                    id = editingFoodId ?: "custom_${System.currentTimeMillis()}",
                                    name = cfName.trim(),
                                    category = "pan_indian",
                                    unitLabel = cfUnit.trim().ifEmpty { "1 serving" },
                                    gramsPerUnit = gramsPerUnit,
                                    kcal = computedKcal,
                                    protein = pVal,
                                    carbs = cVal,
                                    fat = fVal,
                                    isCustom = true
                                )
                                onAddCustomFood(item)
                                performActionHaptic(view)
                                statusText = if (isEditing) "Updated ${item.name}" else "Saved ${item.name} to local library"
                                resetCustomFoodForm()
                            },
                            enabled = canSave,
                            modifier = Modifier
                                .weight(1f)
                                .minTouchTarget()
                        ) {
                            Text(if (editingFoodId != null) "Update custom food" else "Save to local library")
                        }
                    }

                    if (customFoods.isNotEmpty()) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                        customFoods.forEach { food ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .minTouchTarget()
                                    .clickable {
                                        editingFoodId = food.id
                                        cfWords = ""
                                        cfName = food.name
                                        cfNameManual = true
                                        cfUnit = food.unitLabel
                                        cfGrams = food.gramsPerUnit.roundToInt().toString()
                                        cfKcal = food.kcal.toString()
                                        cfP = food.protein.toString()
                                        cfF = food.fat.toString()
                                        cfC = food.carbs.toString()
                                    }
                                    .padding(vertical = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(food.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                    Text(
                                        "${food.kcal} kcal · ${food.unitLabel} · ${food.protein}P ${food.fat}F ${food.carbs}C",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                IconButton(
                                    onClick = {
                                        onDeleteCustomFood(food.id)
                                        if (editingFoodId == food.id) resetCustomFoodForm()
                                        performActionHaptic(view, isDestructive = true)
                                        statusText = "Removed ${food.name}"
                                    },
                                    modifier = Modifier.minTouchTarget()
                                ) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Delete ${food.name}")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
