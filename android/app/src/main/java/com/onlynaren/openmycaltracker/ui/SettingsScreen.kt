package com.onlynaren.openmycaltracker.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.onlynaren.openmycaltracker.data.AppSettings
import com.onlynaren.openmycaltracker.data.PlanConfig
import java.time.LocalDate

@Composable
fun SettingsScreen(
    settings: AppSettings,
    plan: PlanConfig,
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
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("amber" to "Amber", "sage" to "Sage", "copper" to "Copper", "slate" to "Slate").forEach { (id, label) ->
                            FilterChip(
                                selected = settings.accentColor == id,
                                onClick = { onUpdateSettings(settings.copy(accentColor = id)) },
                                label = { Text(label) },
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
    }
}
