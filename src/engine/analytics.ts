import type { DayMeta, DayType, LogEntry, PlanConfig, UserProfile, WeightEntry } from '../types';
import { addDays, diffDays, toDateKey } from './date';

const ACTIVITY_MULTIPLIERS: Record<UserProfile['activityLevel'], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9
};

export function computeBmr(profile: UserProfile, weightKg: number): number {
  const w = weightKg > 30 ? weightKg : 70;
  const h = profile.heightCm > 100 ? profile.heightCm : 170;
  const a = profile.age > 10 ? profile.age : 25;
  const sexOffset = profile.sex === 'male' ? 5 : -161;
  return Math.round(10 * w + 6.25 * h - 5 * a + sexOffset);
}

export function computeBaselineExpenditure(profile: UserProfile, weightKg: number): number {
  const bmr = computeBmr(profile, weightKg);
  const mult = ACTIVITY_MULTIPLIERS[profile.activityLevel] ?? 1.55;
  return Math.max(1100, Math.min(4800, Math.round(bmr * mult)));
}

export interface TrendPoint {
  date: string;
  scaleKg: number | null;
  trendKg: number;
}

const EWMA_ALPHA = 0.12;
const KCAL_PER_KG = 7700;

export function computeTrendWeights(weights: WeightEntry[]): TrendPoint[] {
  if (weights.length === 0) return [];
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((w) => [w.date, w.weightKg]));

  const start = sorted[0].date;
  const end = sorted[sorted.length - 1].date;
  const totalDays = Math.max(0, diffDays(start, end));

  const points: TrendPoint[] = [];
  let trend = sorted[0].weightKg;
  let lastKnown = sorted[0].weightKg;

  for (let i = 0; i <= totalDays; i++) {
    const date = addDays(start, i);
    const scale = byDate.get(date) ?? null;
    const obs = scale ?? lastKnown;
    if (scale !== null) lastKnown = scale;
    trend = i === 0 ? obs : trend + EWMA_ALPHA * (obs - trend);
    points.push({
      date,
      scaleKg: scale,
      trendKg: Math.round(trend * 100) / 100
    });
  }
  return points;
}

export function getTrendDelta(
  trendPoints: TrendPoint[],
  daysAgo: number
): { change: number; perWeek: number } | null {
  if (trendPoints.length < 2) return null;
  const latest = trendPoints[trendPoints.length - 1];
  const targetDate = addDays(latest.date, -daysAgo);
  const past = trendPoints.find((p) => p.date >= targetDate);
  if (!past || past.date === latest.date) return null;
  const actualDays = Math.max(1, diffDays(past.date, latest.date));
  if (actualDays < Math.min(daysAgo, 2)) return null;
  const change = Math.round((latest.trendKg - past.trendKg) * 100) / 100;
  const perWeek = Math.round(((change / actualDays) * 7) * 100) / 100;
  return { change, perWeek };
}

export interface ExpenditureEstimate {
  kcal: number;
  confidenceRange: number;
  isCalibrated: boolean;
  validLoggedDays: number;
  weighIns: number;
}

export function computeAdaptiveExpenditure(
  logs: LogEntry[],
  dayMeta: DayMeta[],
  weights: WeightEntry[],
  plan: PlanConfig,
  todayKey = toDateKey()
): ExpenditureEstimate {
  const windowStart = addDays(todayKey, -20);
  const metaMap = new Map(dayMeta.map((m) => [m.date, m.status]));

  const dailyKcal = new Map<string, number>();
  for (const l of logs) {
    if (l.date < windowStart || l.date > todayKey) continue;
    dailyKcal.set(l.date, (dailyKcal.get(l.date) ?? 0) + l.kcal);
  }

  let validLoggedDays = 0;
  let totalIntake = 0;
  for (let i = 0; i <= 20; i++) {
    const d = addDays(windowStart, i);
    const status = metaMap.get(d);
    if (status === 'partial') continue;
    if (status === 'fasted') {
      validLoggedDays++;
      continue;
    }
    const kcal = dailyKcal.get(d) ?? 0;
    if (status === 'normal' || kcal > 0) {
      validLoggedDays++;
      totalIntake += kcal;
    }
  }

  const recentWeights = weights.filter((w) => w.date >= windowStart && w.date <= todayKey);
  const trendPoints = computeTrendWeights(weights);
  const recentTrend = trendPoints.filter((p) => p.date >= windowStart && p.date <= todayKey);

  // Guardrail: require >= 10 valid logged days and >= 3 weigh-ins before adapting TDEE.
  if (validLoggedDays < 10 || recentWeights.length < 3 || recentTrend.length < 7) {
    const latestW =
      recentTrend.length > 0
        ? recentTrend[recentTrend.length - 1].trendKg
        : plan.goalWeightKg;
    const baseline = plan.profile
      ? computeBaselineExpenditure(plan.profile, latestW)
      : plan.estimatedExpenditure;
    return {
      kcal: baseline,
      confidenceRange: Math.max(200, 320 - validLoggedDays * 8),
      isCalibrated: false,
      validLoggedDays,
      weighIns: recentWeights.length
    };
  }

  const avgIntake = totalIntake / validLoggedDays;
  const firstT = recentTrend[0];
  const lastT = recentTrend[recentTrend.length - 1];
  const spanDays = Math.max(7, diffDays(firstT.date, lastT.date));
  const weightDeltaKg = lastT.trendKg - firstT.trendKg;
  const dailyBalance = (weightDeltaKg * KCAL_PER_KG) / spanDays;
  const rawEstimate = Math.round(avgIntake - dailyBalance);

  // Clamp extreme swings to reasonable physiological bounds.
  const clamped = Math.max(1100, Math.min(4800, rawEstimate));
  const confidenceRange = Math.max(110, 260 - validLoggedDays * 6);

  return {
    kcal: clamped,
    confidenceRange,
    isCalibrated: true,
    validLoggedDays,
    weighIns: recentWeights.length
  };
}

export function computeMacroTargets(
  expenditure: number,
  plan: PlanConfig,
  referenceWeightKg: number,
  clampDeltaFromPrevious = false
): { targetCalories: number; targetProtein: number; targetFat: number; targetCarbs: number } {
  let targetCalories: number;

  if (plan.style === 'manual' && plan.manualCalories) {
    targetCalories = plan.manualCalories;
  } else {
    const rate = plan.goalType === 'maintain' ? 0 : plan.rateKgPerWeek;
    const dailyDelta = (rate * KCAL_PER_KG) / 7;
    let raw = Math.round(expenditure + dailyDelta);
    if (clampDeltaFromPrevious) {
      const diff = raw - plan.targetCalories;
      if (Math.abs(diff) > 250) {
        raw = plan.targetCalories + Math.sign(diff) * 250;
      }
    }
    targetCalories = plan.calorieFloor > 0 ? Math.max(plan.calorieFloor, raw) : Math.max(800, raw);
  }

  const weight = referenceWeightKg > 30 ? referenceWeightKg : 70;
  const proteinPerKg: Record<PlanConfig['proteinLevel'], number> = {
    low: 1.2,
    moderate: 1.6,
    high: 2.0,
    'extra-high': 2.3
  };

  let targetProtein = Math.round(weight * proteinPerKg[plan.proteinLevel]);
  const maxProteinKcal = targetCalories * 0.45;
  if (targetProtein * 4 > maxProteinKcal) {
    targetProtein = Math.round(maxProteinKcal / 4);
  }

  const remainingKcal = Math.max(0, targetCalories - targetProtein * 4);
  const fatShareOfRemaining: Record<PlanConfig['diet'], number> = {
    balanced: 0.35,
    'low-fat': 0.22,
    'low-carb': 0.58,
    keto: 0.82
  };

  const fatShare = fatShareOfRemaining[plan.diet];
  const targetFat = Math.round((remainingKcal * fatShare) / 9);
  const targetCarbs = Math.max(0, Math.round((remainingKcal - targetFat * 9) / 4));

  return { targetCalories, targetProtein, targetFat, targetCarbs };
}

export function getCycledDayTargets(
  plan: PlanConfig,
  dayType: DayType = 'rest'
): { targetCalories: number; targetProtein: number; targetFat: number; targetCarbs: number } {
  const base = {
    targetCalories: plan.targetCalories,
    targetProtein: plan.targetProtein,
    targetFat: plan.targetFat,
    targetCarbs: plan.targetCarbs
  };
  if (!plan.carbCycling) return base;

  const deltaKcal = Math.round(plan.targetCalories * 0.12);
  if (dayType === 'workout') {
    return {
      ...base,
      targetCalories: plan.targetCalories + deltaKcal,
      targetCarbs: plan.targetCarbs + Math.round(deltaKcal / 4)
    };
  }
  const floor = plan.calorieFloor > 0 ? plan.calorieFloor : 800;
  const restKcal = Math.max(floor, plan.targetCalories - deltaKcal);
  const actualDrop = plan.targetCalories - restKcal;
  return {
    ...base,
    targetCalories: restKcal,
    targetCarbs: Math.max(30, plan.targetCarbs - Math.round(actualDrop / 4))
  };
}

export function computeFiberTarget(targetCalories: number): number {
  return Math.max(20, Math.round((targetCalories / 1000) * 14));
}
