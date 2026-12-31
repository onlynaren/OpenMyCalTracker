package com.onlynaren.openmycaltracker.data

data class FoodItem(
    val id: String,
    val name: String,
    val aliases: List<String> = emptyList(),
    val category: String,
    val unitLabel: String,
    val gramsPerUnit: Double,
    val kcal: Int,
    val protein: Double,
    val carbs: Double,
    val fat: Double,
    val fiber: Double = 0.0,
    val prepScalable: Boolean = false,
    val isCustom: Boolean = false
)

data class LogEntry(
    val id: String,
    val date: String, // YYYY-MM-DD
    val hour: Int,    // 0..23
    val foodId: String,
    val name: String,
    val unitLabel: String,
    val quantity: Double,
    val prepStyle: String, // home | standard | restaurant
    val kcal: Int,
    val protein: Double,
    val carbs: Double,
    val fat: Double,
    val fiber: Double = 0.0,
    val createdAt: Long
)

data class DayMeta(
    val date: String,
    val status: String = "normal", // normal | partial | fasted
    val dayType: String = "rest",  // workout | rest
    val waterMl: Int = 0
)

data class WeightEntry(
    val date: String,
    val weightKg: Double
)

data class UserProfile(
    val sex: String = "male",
    val age: Int = 26,
    val heightCm: Int = 173,
    val activityLevel: String = "moderate",
    val workoutType: String = "strength"
)

data class PlanConfig(
    val goalType: String = "lose", // lose | maintain | gain
    val goalWeightKg: Double = 68.0,
    val rateKgPerWeek: Double = -0.35,
    val proteinLevel: String = "moderate", // low | moderate | high | extra-high
    val targetCalories: Int = 1850,
    val targetProtein: Int = 115,
    val targetFat: Int = 55,
    val targetCarbs: Int = 224,
    val estimatedExpenditure: Int = 2536,
    val carbCycling: Boolean = true,
    val style: String = "coached",
    val lastCheckInDate: String? = null,
    val profile: UserProfile = UserProfile()
)

data class AppSettings(
    val themeMode: String = "dark", // dark | light | system
    val accentColor: String = "amber", // amber | sage | copper | slate
    val startWeightKg: Double? = null,
    val startDate: String? = null,
    val fastingStartAt: Long? = null,
    val fastingGoalHours: Int = 16,
    val lastBackupAt: Long? = null,
    val waterGoalMl: Int = 2500,
    val pinnedFoodIds: List<String> = emptyList(),
    val adaptiveSurfaceTint: Boolean = false,
    val goalReactiveAccent: Boolean = false
)

data class TrendPoint(
    val date: String,
    val scaleKg: Double?,
    val trendKg: Double
)
