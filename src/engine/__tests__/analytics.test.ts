import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveExpenditure,
  computeBaselineExpenditure,
  computeBmr,
  computeFiberTarget,
  computeMacroTargets,
  computeTrendWeights,
  getCycledDayTargets,
  getTrendDelta
} from '../analytics';
import {
  scaleMacros,
  scaleMacrosByGrams,
  searchFoods,
  suggestRemainingFoods
} from '../search';
import type { FoodItem, LogEntry, PlanConfig, WeightEntry } from '../../types';
import { DEFAULT_PLAN } from '../../db/storage';

describe('scaleMacros', () => {
  const dosa: FoodItem = {
    id: 'si_masala_dosa',
    name: 'Masala Dosa',
    category: 'south_breakfast',
    unitLabel: '1 dosa',
    gramsPerUnit: 180,
    kcal: 310,
    protein: 6.2,
    carbs: 48,
    fat: 10.2,
    prepScalable: true
  };

  it('scales restaurant/ghee vs home/light oil on prepScalable foods', () => {
    const std = scaleMacros(dosa, 1, 'standard');
    const home = scaleMacros(dosa, 1, 'home');
    const rest = scaleMacros(dosa, 1, 'restaurant');

    expect(std.kcal).toBe(310);
    expect(home.kcal).toBeLessThan(std.kcal);
    expect(rest.kcal).toBeGreaterThan(std.kcal);
    expect(rest.fat).toBeGreaterThan(std.fat);
  });

  it('does not scale non-prepScalable foods like steamed idli', () => {
    const idli: FoodItem = { ...dosa, id: 'si_idli', prepScalable: false };
    expect(scaleMacros(idli, 2, 'restaurant').kcal).toBe(620);
  });
});

describe('searchFoods', () => {
  const sample: FoodItem[] = [
    {
      id: 'ss_curd',
      name: 'Curd / Dahi',
      aliases: ['thayir', 'mosaru'],
      category: 'south_sides',
      unitLabel: '1 katori',
      gramsPerUnit: 150,
      kcal: 92,
      protein: 4.8,
      carbs: 6.8,
      fat: 4.8
    },
    {
      id: 'si_idli',
      name: 'Idli',
      category: 'south_breakfast',
      unitLabel: '1 idli',
      gramsPerUnit: 50,
      kcal: 78,
      protein: 2.4,
      carbs: 16,
      fat: 0.4
    }
  ];

  it('matches regional aliases like thayir', () => {
    const res = searchFoods(sample, 'thayir');
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('ss_curd');
  });
});

describe('EWMA Trend Weight & Adaptive Expenditure', () => {
  it('smooths daily water swings and computes delta', () => {
    const weights: WeightEntry[] = [
      { date: '2026-10-01', weightKg: 72.0 },
      { date: '2026-10-02', weightKg: 72.6 },
      { date: '2026-10-05', weightKg: 71.4 },
      { date: '2026-10-10', weightKg: 70.9 }
    ];
    const trend = computeTrendWeights(weights);
    expect(trend.length).toBe(10);
    expect(trend[trend.length - 1].trendKg).toBeLessThan(72.0);
    const delta = getTrendDelta(trend, 7);
    expect(delta).not.toBeNull();
    expect(delta!.change).toBeLessThan(0);
  });

  it('stays uncalibrated when fewer than 10 normal logged days exist', () => {
    const logs: LogEntry[] = [
      {
        id: '1',
        date: '2026-10-10',
        hour: 8,
        foodId: 'si_idli',
        name: 'Idli',
        unitLabel: '1 idli',
        quantity: 2,
        prepStyle: 'standard',
        kcal: 156,
        protein: 4.8,
        carbs: 32,
        fat: 0.8,
        createdAt: 1
      }
    ];
    const res = computeAdaptiveExpenditure(logs, [], [], DEFAULT_PLAN, '2026-10-10');
    expect(res.isCalibrated).toBe(false);
    expect(res.kcal).toBe(
      computeBaselineExpenditure(DEFAULT_PLAN.profile!, DEFAULT_PLAN.goalWeightKg)
    );
  });

  it('clamps weekly coached calorie adjustment to +-250 kcal and respects floor', () => {
    const plan: PlanConfig = { ...DEFAULT_PLAN, targetCalories: 1850, calorieFloor: 1200 };
    const targets = computeMacroTargets(1400, plan, 70, true);
    expect(targets.targetCalories).toBeGreaterThanOrEqual(1600);
    expect(targets.targetCalories).toBeGreaterThanOrEqual(1200);
  });

  it('computes Mifflin-St Jeor BMR and baseline TDEE from user profile', () => {
    const bmr = computeBmr(
      {
        sex: 'male',
        age: 26,
        heightCm: 175,
        activityLevel: 'moderate',
        trainingExperience: 'intermediate',
        workoutType: 'strength'
      },
      72
    );
    expect(bmr).toBe(1689);
    const tdee = computeBaselineExpenditure(
      {
        sex: 'male',
        age: 26,
        heightCm: 175,
        activityLevel: 'moderate',
        trainingExperience: 'intermediate',
        workoutType: 'strength'
      },
      72
    );
    expect(tdee).toBe(Math.round(1689 * 1.55));
  });

  it('cycles workout vs rest day calories and computes fiber target', () => {
    const workout = getCycledDayTargets(DEFAULT_PLAN, 'workout');
    const rest = getCycledDayTargets(DEFAULT_PLAN, 'rest');
    expect(workout.targetCalories).toBeGreaterThan(DEFAULT_PLAN.targetCalories);
    expect(rest.targetCalories).toBeLessThan(DEFAULT_PLAN.targetCalories);
    expect(computeFiberTarget(2000)).toBe(28);
  });

  it('scales macros by exact grams and suggests remaining protein foods', () => {
    const chicken: FoodItem = {
      id: 'st_chicken_breast_cooked',
      name: 'Chicken Breast (Boiled / Grilled)',
      category: 'staples_protein',
      unitLabel: '100g',
      gramsPerUnit: 100,
      kcal: 165,
      protein: 31,
      carbs: 0,
      fat: 3.6,
      fiber: 0
    };
    const scaled = scaleMacrosByGrams(chicken, 150, 'standard');
    expect(scaled.kcal).toBe(248);
    expect(scaled.protein).toBe(46.5);

    const sugg = suggestRemainingFoods(
      [chicken],
      { kcal: 400, protein: 40, carbs: 10, fat: 10 },
      'veg'
    );
    expect(sugg).toHaveLength(0);
    const nonVegSugg = suggestRemainingFoods(
      [chicken],
      { kcal: 400, protein: 40, carbs: 10, fat: 10 },
      'non_veg'
    );
    expect(nonVegSugg.length).toBe(1);
  });
});
