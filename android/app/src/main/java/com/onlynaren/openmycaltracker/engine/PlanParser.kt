package com.onlynaren.openmycaltracker.engine

import kotlin.math.roundToInt

data class ParsedPlanText(
    val goalType: String? = null,
    val goalWeightKg: Double? = null,
    val targetCalories: Int? = null,
    val targetProtein: Int? = null,
    val targetFat: Int? = null,
    val targetCarbs: Int? = null,
    val workoutType: String? = null
)

fun parsePlanText(raw: String): ParsedPlanText {
    val text = raw.trim()
    if (text.isEmpty()) return ParsedPlanText()
    val lower = text.lowercase()

    val goalType = when {
        Regex("""\b(lose|cut|cutting|fat\s*loss|deficit)\b""").containsMatchIn(lower) -> "lose"
        Regex("""\b(gain|bulk|bulking|surplus|muscle\s*gain)\b""").containsMatchIn(lower) -> "gain"
        Regex("""\b(maintain|maintenance|recomp)\b""").containsMatchIn(lower) -> "maintain"
        else -> null
    }

    val goalWeightKg = Regex("""(?:goal|target)\s*(?:weight)?\s*(?:to|:)?\s*(\d+(?:\.\d+)?)\s*kg\b""", RegexOption.IGNORE_CASE)
        .find(text)?.groupValues?.getOrNull(1)?.toDoubleOrNull()
        ?: Regex("""\bto\s+(\d+(?:\.\d+)?)\s*kg\b""", RegexOption.IGNORE_CASE)
            .find(text)?.groupValues?.getOrNull(1)?.toDoubleOrNull()

    val parsed = parseNutritionText(text)
    val workoutType = when {
        Regex("""\b(strength|lift|lifting|weights|gym|hypertrophy)\b""").containsMatchIn(lower) -> "strength"
        Regex("""\b(cardio|running|run|cycling|hiit)\b""").containsMatchIn(lower) -> "cardio"
        Regex("""\b(mixed|crossfit|sports)\b""").containsMatchIn(lower) -> "mixed"
        else -> null
    }

    return ParsedPlanText(
        goalType = goalType,
        goalWeightKg = goalWeightKg,
        targetCalories = parsed.kcal,
        targetProtein = parsed.protein?.roundToInt(),
        targetFat = parsed.fat?.roundToInt(),
        targetCarbs = parsed.carbs?.roundToInt(),
        workoutType = workoutType
    )
}
