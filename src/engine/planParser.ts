import type {
  ActivityLevel,
  DietaryPreference,
  GoalType,
  PlanConfig,
  UserProfile,
  WorkoutType
} from '../types';
import { computeBaselineExpenditure, computeMacroTargets } from './analytics';

export interface ParsedPlanResult {
  nextPlan: PlanConfig;
  detected: string[];
}

function extractNumber(text: string, patterns: RegExp[]): number | null {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const cleaned = m[1].replace(/,/g, '');
      const n = Number(cleaned);
      if (!Number.isNaN(n) && n > 0) return n;
    }
  }
  return null;
}

/**
 * Parses pasted AI workout and diet plan text into a concrete PlanConfig update.
 */
export function parsePlanText(
  raw: string,
  currentPlan: PlanConfig,
  refWeightKg: number
): ParsedPlanResult {
  const text = raw.trim();
  if (!text) return { nextPlan: currentPlan, detected: [] };

  const lower = text.toLowerCase();
  const detected: string[] = [];
  const profile: UserProfile = {
    ...(currentPlan.profile ?? {
      sex: 'male',
      age: 26,
      heightCm: 173,
      activityLevel: 'moderate',
      trainingExperience: 'intermediate',
      workoutType: 'strength',
      dietaryPreference: 'non_veg'
    })
  };

  let goalType: GoalType = currentPlan.goalType;
  let rateKgPerWeek = currentPlan.rateKgPerWeek;
  let goalWeightKg = currentPlan.goalWeightKg;
  let carbCycling = currentPlan.carbCycling ?? true;

  // 1. Goal type
  if (/\b(fat\s*loss|cut|cutting|lose\s*weight|calorie\s*deficit|deficit)\b/i.test(lower)) {
    goalType = 'lose';
    if (rateKgPerWeek >= 0) rateKgPerWeek = -0.4;
    detected.push('Goal: Lose fat');
  } else if (/\b(bulk|bulking|lean\s*gain|muscle\s*gain|gain\s*weight|surplus)\b/i.test(lower)) {
    goalType = 'gain';
    if (rateKgPerWeek <= 0) rateKgPerWeek = 0.25;
    detected.push('Goal: Gain muscle');
  } else if (/\b(maintain|maintenance|recomp|recomposition)\b/i.test(lower)) {
    goalType = 'maintain';
    rateKgPerWeek = 0;
    detected.push('Goal: Maintain');
  }

  // 2. Goal weight
  const parsedGoalWeight = extractNumber(text, [
    /(?:goal|target)\s*weight\s*[:=-]?\s*(\d{2,3}(?:\.\d+)?)\s*kg/i,
    /(?:to|reach)\s*(\d{2,3}(?:\.\d+)?)\s*kg/i
  ]);
  if (parsedGoalWeight && parsedGoalWeight >= 35 && parsedGoalWeight <= 250) {
    goalWeightKg = parsedGoalWeight;
    detected.push(`Goal weight: ${goalWeightKg} kg`);
  }

  // 3. Weekly rate
  const parsedRate = extractNumber(text, [
    /(\d(?:\.\d{1,2})?)\s*kg\s*(?:\/|per)\s*(?:week|wk)/i
  ]);
  if (parsedRate && parsedRate >= 0.1 && parsedRate <= 1.0 && goalType !== 'maintain') {
    rateKgPerWeek = goalType === 'lose' ? -parsedRate : parsedRate;
    detected.push(`Pace: ${rateKgPerWeek > 0 ? '+' : ''}${rateKgPerWeek.toFixed(2)} kg/wk`);
  }

  // 4. Workout type & frequency
  const hasStrength = /\b(strength|lifting|weights|hypertrophy|resistance|gym|ppl|push\s*pull|upper\s*lower)\b/i.test(
    lower
  );
  const hasCardio = /\b(cardio|running|jogging|cycling|hiit|swimming|steps)\b/i.test(lower);
  let workoutType: WorkoutType = profile.workoutType;
  if (hasStrength && hasCardio) workoutType = 'mixed';
  else if (hasStrength) workoutType = 'strength';
  else if (hasCardio) workoutType = 'cardio';
  if (workoutType !== profile.workoutType || hasStrength || hasCardio) {
    profile.workoutType = workoutType;
    detected.push(`Training: ${workoutType}`);
  }

  const freqDays = extractNumber(text, [
    /(\d)\s*(?:days?|x|×|workouts?|sessions?)\s*(?:\/|per|a)\s*(?:week|wk)/i
  ]);
  if (freqDays !== null) {
    let activityLevel: ActivityLevel = profile.activityLevel;
    if (freqDays <= 0) activityLevel = 'sedentary';
    else if (freqDays <= 2) activityLevel = 'light';
    else if (freqDays <= 4) activityLevel = 'moderate';
    else if (freqDays <= 6) activityLevel = 'active';
    else activityLevel = 'athlete';
    profile.activityLevel = activityLevel;
    detected.push(`Frequency: ${freqDays}×/wk`);
  }

  if (/\bcarb\s*cycling\b/i.test(lower)) {
    carbCycling = true;
    detected.push('Carb cycling: On');
  }

  // 5. Dietary preference
  let dietPref: DietaryPreference | undefined = profile.dietaryPreference;
  if (/\bvegan\b/i.test(lower)) {
    dietPref = 'vegan';
    detected.push('Diet: Vegan');
  } else if (/\bnon[-\s]?veg\b/i.test(lower)) {
    dietPref = 'non_veg';
    detected.push('Diet: Non-veg');
  } else if (/\beggetarian\b/i.test(lower)) {
    dietPref = 'eggetarian';
    detected.push('Diet: Eggetarian');
  } else if (/\b(vegetarian|pure\s*veg|\bveg\b)\b/i.test(lower)) {
    dietPref = 'veg';
    detected.push('Diet: Vegetarian');
  }
  profile.dietaryPreference = dietPref;

  // 6. Explicit Calories & Macros
  const kcal = extractNumber(text, [
    /(?:calories?|kcal|daily\s*target|energy)\s*[:=-]?\s*(\d{1,3}(?:,\d{3})+|\d{3,4})\s*(?:kcal|cal)?/i,
    /(\d{1,3}(?:,\d{3})+|\d{3,4})\s*(?:kcal|calories)/i
  ]);
  const protein = extractNumber(text, [
    /protein\s*[:=-]?\s*(\d{2,3})\s*g?/i,
    /(\d{2,3})\s*g\s*protein/i,
    /\b(\d{2,3})p\b/i
  ]);
  const carbs = extractNumber(text, [
    /carbs?\s*[:=-]?\s*(\d{2,3})\s*g?/i,
    /(\d{2,3})\s*g\s*carbs?/i,
    /\b(\d{2,3})c\b/i
  ]);
  const fat = extractNumber(text, [
    /fats?\s*[:=-]?\s*(\d{2,3})\s*g?/i,
    /(\d{2,3})\s*g\s*fats?/i,
    /\b(\d{2,3})f\b/i
  ]);

  const exp = computeBaselineExpenditure(profile, refWeightKg);
  const draft: PlanConfig = {
    ...currentPlan,
    goalType,
    goalWeightKg,
    rateKgPerWeek,
    carbCycling,
    profile,
    style: kcal ? 'manual' : currentPlan.style,
    manualCalories: kcal ?? currentPlan.manualCalories
  };

  const computed = computeMacroTargets(exp, draft, refWeightKg, false);
  const finalPlan: PlanConfig = {
    ...draft,
    ...computed,
    estimatedExpenditure: exp,
    targetCalories: kcal ? Math.round(kcal) : computed.targetCalories,
    targetProtein: protein ? Math.round(protein) : computed.targetProtein,
    targetFat: fat ? Math.round(fat) : computed.targetFat,
    targetCarbs: carbs ? Math.round(carbs) : computed.targetCarbs
  };

  if (kcal) detected.push(`Calories: ${finalPlan.targetCalories} kcal`);
  if (protein) detected.push(`Protein: ${finalPlan.targetProtein}g`);
  if (carbs) detected.push(`Carbs: ${finalPlan.targetCarbs}g`);
  if (fat) detected.push(`Fat: ${finalPlan.targetFat}g`);

  return { nextPlan: finalPlan, detected };
}
