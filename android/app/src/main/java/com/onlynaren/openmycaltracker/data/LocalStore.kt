package com.onlynaren.openmycaltracker.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class LocalStore(private val context: Context) {
    private val prefs = context.getSharedPreferences("openmycaltracker_store", Context.MODE_PRIVATE)

    fun loadFoods(): List<FoodItem> {
        val text = context.assets.open("indianFoods.json").bufferedReader().use { it.readText() }
        val arr = JSONArray(text)
        return buildList(arr.length()) {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val aliasesArr = o.optJSONArray("aliases")
                val aliases = if (aliasesArr != null) {
                    List(aliasesArr.length()) { idx -> aliasesArr.getString(idx) }
                } else emptyList()
                add(
                    FoodItem(
                        id = o.getString("id"),
                        name = o.getString("name"),
                        aliases = aliases,
                        category = o.getString("category"),
                        unitLabel = o.getString("unitLabel"),
                        gramsPerUnit = o.optDouble("gramsPerUnit", 100.0),
                        kcal = o.getInt("kcal"),
                        protein = o.optDouble("protein", 0.0),
                        carbs = o.optDouble("carbs", 0.0),
                        fat = o.optDouble("fat", 0.0),
                        fiber = o.optDouble("fiber", 0.0),
                        prepScalable = o.optBoolean("prepScalable", false)
                    )
                )
            }
        }
    }

    fun loadLogs(): List<LogEntry> {
        val raw = prefs.getString("logs", null) ?: return emptyList()
        val arr = JSONArray(raw)
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            LogEntry(
                id = o.getString("id"),
                date = o.getString("date"),
                hour = o.getInt("hour"),
                foodId = o.getString("foodId"),
                name = o.getString("name"),
                unitLabel = o.getString("unitLabel"),
                quantity = o.getDouble("quantity"),
                prepStyle = o.optString("prepStyle", "standard"),
                kcal = o.getInt("kcal"),
                protein = o.getDouble("protein"),
                carbs = o.getDouble("carbs"),
                fat = o.getDouble("fat"),
                fiber = o.optDouble("fiber", 0.0),
                createdAt = o.optLong("createdAt", 0L)
            )
        }
    }

    fun saveLogs(logs: List<LogEntry>) {
        val arr = JSONArray()
        for (l in logs) {
            arr.put(
                JSONObject().apply {
                    put("id", l.id)
                    put("date", l.date)
                    put("hour", l.hour)
                    put("foodId", l.foodId)
                    put("name", l.name)
                    put("unitLabel", l.unitLabel)
                    put("quantity", l.quantity)
                    put("prepStyle", l.prepStyle)
                    put("kcal", l.kcal)
                    put("protein", l.protein)
                    put("carbs", l.carbs)
                    put("fat", l.fat)
                    put("fiber", l.fiber)
                    put("createdAt", l.createdAt)
                }
            )
        }
        prefs.edit().putString("logs", arr.toString()).apply()
    }

    fun loadDayMeta(): List<DayMeta> {
        val raw = prefs.getString("day_meta", null) ?: return emptyList()
        val arr = JSONArray(raw)
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            DayMeta(
                date = o.getString("date"),
                status = o.optString("status", "normal"),
                dayType = o.optString("dayType", "rest"),
                waterMl = o.optInt("waterMl", 0)
            )
        }
    }

    fun saveDayMeta(meta: List<DayMeta>) {
        val arr = JSONArray()
        for (m in meta) {
            arr.put(
                JSONObject().apply {
                    put("date", m.date)
                    put("status", m.status)
                    put("dayType", m.dayType)
                    put("waterMl", m.waterMl)
                }
            )
        }
        prefs.edit().putString("day_meta", arr.toString()).apply()
    }

    fun loadWeights(): List<WeightEntry> {
        val raw = prefs.getString("weights", null) ?: return emptyList()
        val arr = JSONArray(raw)
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            WeightEntry(date = o.getString("date"), weightKg = o.getDouble("weightKg"))
        }
    }

    fun saveWeights(weights: List<WeightEntry>) {
        val arr = JSONArray()
        for (w in weights) {
            arr.put(JSONObject().apply {
                put("date", w.date)
                put("weightKg", w.weightKg)
            })
        }
        prefs.edit().putString("weights", arr.toString()).apply()
    }

    fun loadPlan(): PlanConfig {
        val raw = prefs.getString("plan", null) ?: return PlanConfig()
        val o = JSONObject(raw)
        val p = o.optJSONObject("profile")
        val profile = if (p != null) {
            UserProfile(
                sex = p.optString("sex", "male"),
                age = p.optInt("age", 26),
                heightCm = p.optInt("heightCm", 173),
                activityLevel = p.optString("activityLevel", "moderate"),
                workoutType = p.optString("workoutType", "strength")
            )
        } else UserProfile()
        return PlanConfig(
            goalType = o.optString("goalType", "lose"),
            goalWeightKg = o.optDouble("goalWeightKg", 68.0),
            rateKgPerWeek = o.optDouble("rateKgPerWeek", -0.35),
            proteinLevel = o.optString("proteinLevel", "moderate"),
            targetCalories = o.optInt("targetCalories", 1850),
            targetProtein = o.optInt("targetProtein", 115),
            targetFat = o.optInt("targetFat", 55),
            targetCarbs = o.optInt("targetCarbs", 224),
            estimatedExpenditure = o.optInt("estimatedExpenditure", 2536),
            carbCycling = o.optBoolean("carbCycling", true),
            style = o.optString("style", "coached"),
            lastCheckInDate = o.optString("lastCheckInDate", "").ifEmpty { null },
            profile = profile
        )
    }

    fun savePlan(plan: PlanConfig) {
        val o = JSONObject().apply {
            put("goalType", plan.goalType)
            put("goalWeightKg", plan.goalWeightKg)
            put("rateKgPerWeek", plan.rateKgPerWeek)
            put("proteinLevel", plan.proteinLevel)
            put("targetCalories", plan.targetCalories)
            put("targetProtein", plan.targetProtein)
            put("targetFat", plan.targetFat)
            put("targetCarbs", plan.targetCarbs)
            put("estimatedExpenditure", plan.estimatedExpenditure)
            put("carbCycling", plan.carbCycling)
            put("style", plan.style)
            if (plan.lastCheckInDate != null) put("lastCheckInDate", plan.lastCheckInDate)
            put("profile", JSONObject().apply {
                put("sex", plan.profile.sex)
                put("age", plan.profile.age)
                put("heightCm", plan.profile.heightCm)
                put("activityLevel", plan.profile.activityLevel)
                put("workoutType", plan.profile.workoutType)
            })
        }
        prefs.edit().putString("plan", o.toString()).apply()
    }

    fun loadSettings(): AppSettings {
        val raw = prefs.getString("settings", null) ?: return AppSettings()
        val o = JSONObject(raw)
        val pinnedArr = o.optJSONArray("pinnedFoodIds")
        val pinned = if (pinnedArr != null) {
            List(pinnedArr.length()) { idx -> pinnedArr.getString(idx) }
        } else emptyList()
        return AppSettings(
            themeMode = o.optString("themeMode", "dark"),
            accentColor = o.optString("accentColor", "amber"),
            startWeightKg = if (o.has("startWeightKg")) o.getDouble("startWeightKg") else null,
            startDate = o.optString("startDate", "").ifEmpty { null },
            fastingStartAt = if (o.has("fastingStartAt")) o.getLong("fastingStartAt") else null,
            fastingGoalHours = o.optInt("fastingGoalHours", 16),
            lastBackupAt = if (o.has("lastBackupAt")) o.getLong("lastBackupAt") else null,
            waterGoalMl = o.optInt("waterGoalMl", 2500),
            pinnedFoodIds = pinned,
            adaptiveSurfaceTint = o.optBoolean("adaptiveSurfaceTint", false),
            goalReactiveAccent = o.optBoolean("goalReactiveAccent", false)
        )
    }

    fun saveSettings(settings: AppSettings) {
        val o = JSONObject().apply {
            put("themeMode", settings.themeMode)
            put("accentColor", settings.accentColor)
            if (settings.startWeightKg != null) put("startWeightKg", settings.startWeightKg)
            if (settings.startDate != null) put("startDate", settings.startDate)
            if (settings.fastingStartAt != null) put("fastingStartAt", settings.fastingStartAt)
            put("fastingGoalHours", settings.fastingGoalHours)
            if (settings.lastBackupAt != null) put("lastBackupAt", settings.lastBackupAt)
            put("waterGoalMl", settings.waterGoalMl)
            put("pinnedFoodIds", JSONArray(settings.pinnedFoodIds))
            put("adaptiveSurfaceTint", settings.adaptiveSurfaceTint)
            put("goalReactiveAccent", settings.goalReactiveAccent)
        }
        prefs.edit().putString("settings", o.toString()).apply()
    }

    fun loadCustomFoods(): List<FoodItem> {
        val raw = prefs.getString("custom_foods", null) ?: return emptyList()
        val arr = JSONArray(raw)
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val aliasesArr = o.optJSONArray("aliases")
            val aliases = if (aliasesArr != null) {
                List(aliasesArr.length()) { idx -> aliasesArr.getString(idx) }
            } else emptyList()
            FoodItem(
                id = o.getString("id"),
                name = o.getString("name"),
                aliases = aliases,
                category = o.optString("category", "pan_indian"),
                unitLabel = o.optString("unitLabel", "1 serving"),
                gramsPerUnit = o.optDouble("gramsPerUnit", 100.0),
                kcal = o.getInt("kcal"),
                protein = o.optDouble("protein", 0.0),
                carbs = o.optDouble("carbs", 0.0),
                fat = o.optDouble("fat", 0.0),
                fiber = o.optDouble("fiber", 0.0),
                prepScalable = o.optBoolean("prepScalable", false),
                isCustom = true
            )
        }
    }

    fun saveCustomFoods(foods: List<FoodItem>) {
        val arr = JSONArray()
        for (f in foods) {
            arr.put(
                JSONObject().apply {
                    put("id", f.id)
                    put("name", f.name)
                    put("aliases", JSONArray(f.aliases))
                    put("category", f.category)
                    put("unitLabel", f.unitLabel)
                    put("gramsPerUnit", f.gramsPerUnit)
                    put("kcal", f.kcal)
                    put("protein", f.protein)
                    put("carbs", f.carbs)
                    put("fat", f.fat)
                    put("fiber", f.fiber)
                    put("prepScalable", f.prepScalable)
                    put("isCustom", true)
                }
            )
        }
        prefs.edit().putString("custom_foods", arr.toString()).apply()
    }

    fun exportBackupJson(): String {
        return JSONObject().apply {
            put("version", 1)
            put("exportedAt", System.currentTimeMillis())
            put("logs", JSONArray(prefs.getString("logs", "[]")))
            put("dayMeta", JSONArray(prefs.getString("day_meta", "[]")))
            put("weights", JSONArray(prefs.getString("weights", "[]")))
            put("customFoods", JSONArray(prefs.getString("custom_foods", "[]")))
            put("plan", JSONObject(prefs.getString("plan", "{}")))
            put("settings", JSONObject(prefs.getString("settings", "{}")))
        }.toString(2)
    }

    fun importBackupJson(json: String) {
        val o = JSONObject(json)
        prefs.edit().apply {
            if (o.has("logs")) putString("logs", o.getJSONArray("logs").toString())
            if (o.has("dayMeta")) putString("day_meta", o.getJSONArray("dayMeta").toString())
            if (o.has("weights")) putString("weights", o.getJSONArray("weights").toString())
            if (o.has("customFoods")) putString("custom_foods", o.getJSONArray("customFoods").toString())
            if (o.has("plan") && o.getJSONObject("plan").length() > 0) {
                putString("plan", o.getJSONObject("plan").toString())
            }
            if (o.has("settings") && o.getJSONObject("settings").length() > 0) {
                putString("settings", o.getJSONObject("settings").toString())
            }
        }.apply()
    }
}
