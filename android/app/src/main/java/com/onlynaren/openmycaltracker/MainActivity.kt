package com.onlynaren.openmycaltracker

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.FormatListBulleted
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.TrackChanges
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.onlynaren.openmycaltracker.data.DayMeta
import com.onlynaren.openmycaltracker.data.LocalStore
import com.onlynaren.openmycaltracker.data.WeightEntry
import com.onlynaren.openmycaltracker.engine.computeAdaptiveExpenditure
import com.onlynaren.openmycaltracker.engine.computeMacroTargets
import com.onlynaren.openmycaltracker.engine.computeTrendWeights
import com.onlynaren.openmycaltracker.ui.DashboardScreen
import com.onlynaren.openmycaltracker.ui.LogScreen
import com.onlynaren.openmycaltracker.ui.OpenMyCalTrackerTheme
import com.onlynaren.openmycaltracker.ui.PlanScreen
import com.onlynaren.openmycaltracker.ui.QuickLogSheet
import com.onlynaren.openmycaltracker.ui.SettingsScreen
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = LocalStore(applicationContext)
        val builtinFoods = store.loadFoods()

        setContent {
            var logs by remember { mutableStateOf(store.loadLogs()) }
            var dayMeta by remember { mutableStateOf(store.loadDayMeta()) }
            var weights by remember { mutableStateOf(store.loadWeights()) }
            var customFoods by remember { mutableStateOf(store.loadCustomFoods()) }
            var plan by remember { mutableStateOf(store.loadPlan()) }
            var settings by remember { mutableStateOf(store.loadSettings()) }
            val allFoods = remember(customFoods, builtinFoods) { customFoods + builtinFoods }

            var selectedDate by remember { mutableStateOf(LocalDate.now().toString()) }
            var quickLogHour by remember { mutableIntStateOf(-1) }

            val navController = rememberNavController()
            val snackbarHostState = remember { SnackbarHostState() }
            val scope = rememberCoroutineScope()

            fun runCheckIn() {
                val today = LocalDate.now().toString()
                val (exp, _, _) = computeAdaptiveExpenditure(logs, dayMeta, weights, plan, today)
                val trend = computeTrendWeights(weights)
                val refW = trend.lastOrNull()?.trendKg ?: plan.goalWeightKg
                val computed = computeMacroTargets(exp, plan, refW)
                val next = if (plan.style == "manual") {
                    computed.copy(targetProtein = plan.targetProtein, lastCheckInDate = today)
                } else {
                    computed.copy(lastCheckInDate = today)
                }
                plan = next
                store.savePlan(next)
            }

            val todayKey = LocalDate.now().toString()
            val effectiveAccent = if (settings.goalReactiveAccent) {
                val todayLogs = logs.filter { it.date == todayKey }
                val todayKcal = todayLogs.sumOf { it.kcal }
                val todayProtein = todayLogs.sumOf { it.protein }
                when {
                    todayKcal > plan.targetCalories * 1.05 -> "amber"
                    todayKcal >= plan.targetCalories * 0.85 && todayProtein >= plan.targetProtein * 0.85 -> "sage"
                    else -> "slate"
                }
            } else {
                settings.accentColor
            }

            OpenMyCalTrackerTheme(
                themeMode = settings.themeMode,
                accentColor = effectiveAccent,
                adaptiveSurfaceTint = settings.adaptiveSurfaceTint
            ) {
                val backStackEntry by navController.currentBackStackEntryAsState()
                val currentRoute = backStackEntry?.destination?.route ?: "dashboard"

                Scaffold(
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    floatingActionButton = {
                        FloatingActionButton(
                            onClick = { quickLogHour = LocalTime.now().hour }
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = "Quick add food")
                        }
                    },
                    bottomBar = {
                        NavigationBar {
                            val tabs = listOf(
                                Triple("dashboard", "Dashboard", Icons.Outlined.Dashboard),
                                Triple("log", "Log", Icons.Outlined.FormatListBulleted),
                                Triple("plan", "Plan", Icons.Outlined.TrackChanges),
                                Triple("settings", "Settings", Icons.Outlined.Settings)
                            )
                            tabs.forEach { (route, label, icon) ->
                                NavigationBarItem(
                                    selected = currentRoute == route,
                                    onClick = {
                                        navController.navigate(route) {
                                            popUpTo(navController.graph.findStartDestination().id) {
                                                saveState = true
                                            }
                                            launchSingleTop = true
                                            restoreState = true
                                        }
                                    },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label) }
                                )
                            }
                        }
                    }
                ) { innerPadding ->
                    NavHost(
                        navController = navController,
                        startDestination = "dashboard",
                        modifier = Modifier.padding(innerPadding)
                    ) {
                        composable("dashboard") {
                            DashboardScreen(
                                logs = logs,
                                dayMeta = dayMeta,
                                weights = weights,
                                plan = plan,
                                settings = settings,
                                onSaveWeight = { kg ->
                                    val today = LocalDate.now().toString()
                                    val updated = weights.filterNot { it.date == today } + WeightEntry(today, kg)
                                    weights = updated
                                    store.saveWeights(updated)
                                },
                                onRunCheckIn = {
                                    runCheckIn()
                                    navController.navigate("plan")
                                },
                                onOpenLog = { navController.navigate("log") },
                                onOpenSettings = { navController.navigate("settings") }
                            )
                        }
                        composable("log") {
                            LogScreen(
                                selectedDate = selectedDate,
                                onSelectDate = { selectedDate = it },
                                logs = logs,
                                dayMeta = dayMeta,
                                plan = plan,
                                settings = settings,
                                onDeleteLog = { entry ->
                                    logs = logs.filterNot { it.id == entry.id }
                                    store.saveLogs(logs)
                                    scope.launch {
                                        val res = snackbarHostState.showSnackbar(
                                            message = "Removed ${entry.name}",
                                            actionLabel = "Undo",
                                            duration = SnackbarDuration.Short
                                        )
                                        if (res == SnackbarResult.ActionPerformed) {
                                            logs = logs + entry
                                            store.saveLogs(logs)
                                        }
                                    }
                                },
                                onUpdateLog = { updated ->
                                    logs = logs.map { if (it.id == updated.id) updated else it }
                                    store.saveLogs(logs)
                                },
                                onAddWater = { date, ml ->
                                    val existing = dayMeta.find { it.date == date } ?: DayMeta(date)
                                    val updated = dayMeta.filterNot { it.date == date } +
                                        existing.copy(waterMl = existing.waterMl + ml)
                                    dayMeta = updated
                                    store.saveDayMeta(updated)
                                },
                                onSetDayStatus = { date, status ->
                                    val existing = dayMeta.find { it.date == date } ?: DayMeta(date)
                                    val updated = dayMeta.filterNot { it.date == date } +
                                        existing.copy(status = status)
                                    dayMeta = updated
                                    store.saveDayMeta(updated)
                                },
                                onToggleFast = {
                                    val nextStart = if (settings.fastingStartAt != null) null else System.currentTimeMillis()
                                    settings = settings.copy(fastingStartAt = nextStart)
                                    store.saveSettings(settings)
                                },
                                onOpenQuickLog = { hr -> quickLogHour = hr }
                            )
                        }
                        composable("plan") {
                            PlanScreen(
                                plan = plan,
                                weights = weights,
                                onUpdatePlan = { next ->
                                    plan = next
                                    store.savePlan(next)
                                },
                                onRunCheckIn = { runCheckIn() }
                            )
                        }
                        composable("settings") {
                            SettingsScreen(
                                settings = settings,
                                plan = plan,
                                customFoods = customFoods,
                                onAddCustomFood = { food ->
                                    val updated = listOf(food) + customFoods.filterNot { it.id == food.id }
                                    customFoods = updated
                                    store.saveCustomFoods(updated)
                                },
                                onDeleteCustomFood = { id ->
                                    val updated = customFoods.filterNot { it.id == id }
                                    customFoods = updated
                                    store.saveCustomFoods(updated)
                                },
                                onUpdateSettings = { next ->
                                    settings = next
                                    store.saveSettings(next)
                                },
                                onUpdatePlan = { next ->
                                    plan = next
                                    store.savePlan(next)
                                },
                                onExportJson = { store.exportBackupJson() },
                                onImportJson = { raw ->
                                    runCatching {
                                        store.importBackupJson(raw)
                                        logs = store.loadLogs()
                                        dayMeta = store.loadDayMeta()
                                        weights = store.loadWeights()
                                        customFoods = store.loadCustomFoods()
                                        plan = store.loadPlan()
                                        settings = store.loadSettings()
                                        true
                                    }.getOrDefault(false)
                                }
                            )
                        }
                    }
                }

                if (quickLogHour >= 0) {
                    QuickLogSheet(
                        foods = allFoods,
                        logs = logs,
                        pinnedFoodIds = settings.pinnedFoodIds,
                        selectedDate = selectedDate,
                        initialHour = quickLogHour,
                        onDismiss = { quickLogHour = -1 },
                        onLogEntry = { entry ->
                            logs = logs + entry
                            store.saveLogs(logs)
                        },
                        onAddCustomFood = { food ->
                            val updated = listOf(food) + customFoods.filterNot { it.id == food.id }
                            customFoods = updated
                            store.saveCustomFoods(updated)
                        },
                        onTogglePinFood = { foodId ->
                            val nextPinned = if (foodId in settings.pinnedFoodIds) {
                                settings.pinnedFoodIds.filterNot { it == foodId }
                            } else {
                                listOf(foodId) + settings.pinnedFoodIds
                            }
                            settings = settings.copy(pinnedFoodIds = nextPinned)
                            store.saveSettings(settings)
                        }
                    )
                }
            }
        }
    }
}
