package com.onlynaren.openmycaltracker.engine

import com.onlynaren.openmycaltracker.data.FoodItem
import kotlin.math.max
import kotlin.math.roundToInt

data class ParsedNutritionText(
    val name: String? = null,
    val unitLabel: String? = null,
    val gramsPerUnit: Int? = null,
    val kcal: Int? = null,
    val protein: Double? = null,
    val fat: Double? = null,
    val carbs: Double? = null,
    val kcalEstimated: Boolean = false
)

private const val NUM_OR_RANGE = """(\d+(?:\.\d+)?)(?:\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?))?"""

private data class NutrientMatch(val value: Double, val start: Int, val end: Int)

private fun parseNumOrRange(a: String, b: String?): Double {
    val n1 = a.toDoubleOrNull() ?: 0.0
    if (b.isNullOrEmpty()) return (n1 * 10.0).roundToInt() / 10.0
    val n2 = b.toDoubleOrNull() ?: n1
    return (((n1 + n2) / 2.0) * 10.0).roundToInt() / 10.0
}

private fun matchFirst(text: String, patterns: List<Regex>): NutrientMatch? {
    for (re in patterns) {
        val m = re.find(text) ?: continue
        val a = m.groupValues.getOrNull(1) ?: continue
        val b = m.groupValues.getOrNull(2)?.takeIf { it.isNotEmpty() }
        return NutrientMatch(
            value = parseNumOrRange(a, b),
            start = m.range.first,
            end = m.range.last + 1
        )
    }
    return null
}

/**
 * Extracts calories, protein, fat, carbs (and optional name/grams) from free-form text.
 * Supports ranges like "3.6–4 g of fat" by taking the midpoint.
 */
fun parseNutritionText(raw: String): ParsedNutritionText {
    val text = raw.trim()
    if (text.isEmpty()) return ParsedNutritionText()

    val kcalMatch = matchFirst(
        text,
        listOf(
            Regex("""$NUM_OR_RANGE\s*(?:k?cals?|calories?)\b""", RegexOption.IGNORE_CASE),
            Regex("""\b(?:calories?|k?cals?)\s*[:=\-]?\s*$NUM_OR_RANGE""", RegexOption.IGNORE_CASE)
        )
    )

    val proteinMatch = matchFirst(
        text,
        listOf(
            Regex(
                """$NUM_OR_RANGE\s*(?:g(?:rams?)?\s*(?:of\s+)?)?(?:protein|prot|pro|(?<=[\d\s])p)\b""",
                RegexOption.IGNORE_CASE
            ),
            Regex(
                """\b(?:protein|prot|pro|p)\s*[:=\-]?\s*$NUM_OR_RANGE\s*(?:g(?:rams?)?)?\b""",
                RegexOption.IGNORE_CASE
            )
        )
    )

    val fatMatch = matchFirst(
        text,
        listOf(
            Regex(
                """$NUM_OR_RANGE\s*(?:g(?:rams?)?\s*(?:of\s+)?)?(?:total\s+)?(?:fats?|(?<=[\d\s])f)\b""",
                RegexOption.IGNORE_CASE
            ),
            Regex(
                """\b(?:total\s+fat|fats?|f)\s*[:=\-]?\s*$NUM_OR_RANGE\s*(?:g(?:rams?)?)?\b""",
                RegexOption.IGNORE_CASE
            )
        )
    )

    val carbsMatch = matchFirst(
        text,
        listOf(
            Regex(
                """$NUM_OR_RANGE\s*(?:g(?:rams?)?\s*(?:of\s+)?)?(?:net\s+)?(?:carbohydrates?|carbs?|(?<=[\d\s])c)\b""",
                RegexOption.IGNORE_CASE
            ),
            Regex(
                """\b(?:net\s+carbs?|carbohydrates?|carbs?|c)\s*[:=\-]?\s*$NUM_OR_RANGE\s*(?:g(?:rams?)?)?\b""",
                RegexOption.IGNORE_CASE
            )
        )
    )

    val spans = listOfNotNull(kcalMatch, proteinMatch, fatMatch, carbsMatch)
        .map { it.start to it.end }
        .sortedBy { it.first }

    if (spans.isEmpty()) return ParsedNutritionText()

    var cursor = 0
    val leftoverSb = StringBuilder()
    for ((start, end) in spans) {
        if (start > cursor) leftoverSb.append(' ').append(text.substring(cursor, start))
        cursor = max(cursor, end)
    }
    if (cursor < text.length) leftoverSb.append(' ').append(text.substring(cursor))

    var leftover = leftoverSb.toString()
        .replace(Regex("""\b(and|with|per|contains|has|macros?|nutrition)\b""", RegexOption.IGNORE_CASE), " ")
        .replace(Regex("""[,:;|()\[\]–—-]+"""), " ")
        .replace(Regex("""\s+"""), " ")
        .trim()

    var gramsPerUnit: Int? = null
    var unitLabel: String? = null
    if (leftover.isNotEmpty()) {
        val wt = Regex("""\b(\d+(?:\.\d+)?)\s*(g|grams?|ml)\b""", RegexOption.IGNORE_CASE).find(leftover)
        if (wt != null) {
            val valNum = (wt.groupValues[1].toDoubleOrNull() ?: 0.0).roundToInt()
            if (valNum > 0) {
                gramsPerUnit = valNum
                val unit = if (wt.groupValues[2].lowercase().startsWith("ml")) "ml" else "g"
                unitLabel = "$valNum$unit"
                leftover = (leftover.substring(0, wt.range.first) + " " + leftover.substring(wt.range.last + 1))
                    .replace(Regex("""\s+"""), " ")
                    .trim()
            }
        }
    }

    val protein = proteinMatch?.value
    val fat = fatMatch?.value
    val carbs = carbsMatch?.value

    var kcal = kcalMatch?.value?.roundToInt()
    var kcalEstimated = false
    if (kcal == null && (protein != null || fat != null || carbs != null)) {
        kcal = ((protein ?: 0.0) * 4.0 + (carbs ?: 0.0) * 4.0 + (fat ?: 0.0) * 9.0).roundToInt()
        kcalEstimated = true
    }

    return ParsedNutritionText(
        name = leftover.takeIf { it.length >= 2 },
        unitLabel = unitLabel,
        gramsPerUnit = gramsPerUnit,
        kcal = kcal,
        protein = protein,
        fat = fat,
        carbs = carbs,
        kcalEstimated = kcalEstimated
    )
}

data class ParsedFoodLookup(
    val name: String,
    val unitLabel: String,
    val gramsPerUnit: Int,
    val kcal: Int,
    val protein: Double,
    val fat: Double,
    val carbs: Double,
    val matchedCount: Int
)

fun parseFoodsFromText(raw: String, foods: List<FoodItem>): ParsedFoodLookup? {
    val parts = raw.split(Regex("""[+,;\n&]+|\band\b""", RegexOption.IGNORE_CASE))
        .map { it.trim() }
        .filter { it.isNotEmpty() }
    if (parts.isEmpty()) return null

    var kcal = 0.0
    var protein = 0.0
    var fat = 0.0
    var carbs = 0.0
    var grams = 0.0
    val labels = mutableListOf<String>()
    val qtyRe = Regex("""^(\d+(?:\.\d+)?)\s*(?:(g|grams?|ml)\b|(?:x\s*))?(.+)$""", RegexOption.IGNORE_CASE)

    for (part in parts) {
        val m = qtyRe.find(part)
        val rawAmount = max(0.1, m?.groupValues?.getOrNull(1)?.toDoubleOrNull() ?: 1.0)
        val weightUnit = m?.groupValues?.getOrNull(2)?.lowercase()?.takeIf { it.isNotEmpty() }
        val term = (m?.groupValues?.getOrNull(3) ?: part)
            .replace(Regex("""^of\s+""", RegexOption.IGNORE_CASE), "")
            .trim()
        if (term.length < 2) continue

        var hit = searchFoods(foods, term).firstOrNull()
        if (hit == null && term.endsWith("s", ignoreCase = true)) {
            hit = searchFoods(foods, term.replace(Regex("""e?s$""", RegexOption.IGNORE_CASE), "")).firstOrNull()
        }
        if (hit == null) continue

        val qty = if (weightUnit != null) rawAmount / max(1.0, hit.gramsPerUnit) else rawAmount
        kcal += hit.kcal * qty
        protein += hit.protein * qty
        fat += hit.fat * qty
        carbs += hit.carbs * qty
        grams += hit.gramsPerUnit * qty
        labels.add(
            when {
                weightUnit != null -> "${rawAmount.roundToInt()}${if (weightUnit.startsWith("ml")) "ml" else "g"} ${hit.name}"
                qty == 1.0 -> hit.name
                else -> "${qty}x ${hit.name}"
            }
        )
    }

    if (labels.isEmpty()) return null
    return ParsedFoodLookup(
        name = labels.joinToString(" + "),
        unitLabel = if (labels.size == 1) "1 serving" else "1 combo",
        gramsPerUnit = max(1, grams.roundToInt()),
        kcal = kcal.roundToInt(),
        protein = (protein * 10.0).roundToInt() / 10.0,
        fat = (fat * 10.0).roundToInt() / 10.0,
        carbs = (carbs * 10.0).roundToInt() / 10.0,
        matchedCount = labels.size
    )
}
