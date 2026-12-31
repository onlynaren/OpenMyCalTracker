import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAN } from '../../db/storage';
import { parsePlanText } from '../planParser';

describe('parsePlanText', () => {
  it('parses AI workout and diet plan text into targets and profile', () => {
    const sample = `
      Goal: Fat loss to reach 66 kg at 0.5 kg/week.
      Workout: 4 days/week strength training + cardio, carb cycling.
      Diet: 1,900 kcal, 140g protein, 175g carbs, 55g fat. Vegetarian.
    `;
    const { nextPlan, detected } = parsePlanText(sample, DEFAULT_PLAN, 72);
    expect(nextPlan.goalType).toBe('lose');
    expect(nextPlan.goalWeightKg).toBe(66);
    expect(nextPlan.rateKgPerWeek).toBe(-0.5);
    expect(nextPlan.targetCalories).toBe(1900);
    expect(nextPlan.targetProtein).toBe(140);
    expect(nextPlan.targetCarbs).toBe(175);
    expect(nextPlan.targetFat).toBe(55);
    expect(nextPlan.profile?.workoutType).toBe('mixed');
    expect(nextPlan.profile?.activityLevel).toBe('moderate');
    expect(nextPlan.profile?.dietaryPreference).toBe('veg');
    expect(nextPlan.carbCycling).toBe(true);
    expect(detected.length).toBeGreaterThan(4);
  });

  it('handles bulk/muscle gain plans cleanly', () => {
    const { nextPlan } = parsePlanText(
      'Lean bulk plan: 2600 kcal, 150g protein, 5 days/week gym',
      DEFAULT_PLAN,
      68
    );
    expect(nextPlan.goalType).toBe('gain');
    expect(nextPlan.targetCalories).toBe(2600);
    expect(nextPlan.targetProtein).toBe(150);
    expect(nextPlan.profile?.workoutType).toBe('strength');
    expect(nextPlan.profile?.activityLevel).toBe('active');
  });
});
