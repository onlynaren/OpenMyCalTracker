import { describe, expect, it } from 'vitest';
import { parseFoodsFromText, parseNutritionText } from '../nutritionParser';
import { searchFoods } from '../search';
import indianFoodsJson from '../../data/indianFoods.json';
import type { FoodItem } from '../../types';

const FOODS = indianFoodsJson as FoodItem[];

describe('parseNutritionText', () => {
  it('parses the user example with range and "g of" phrasing', () => {
    const res = parseNutritionText('165 calories, 31 g of protein, 3.6–4 g of fat, and 0 g of carbs');
    expect(res.kcal).toBe(165);
    expect(res.protein).toBe(31);
    expect(res.fat).toBe(3.8);
    expect(res.carbs).toBe(0);
    expect(res.name).toBeUndefined();
  });

  it('extracts optional food name and serving weight alongside macros', () => {
    const res = parseNutritionText(
      'Chicken breast 100g: 165 calories, 31 g of protein, 3.6-4 g of fat, 0 g carbs'
    );
    expect(res.name).toBe('Chicken breast');
    expect(res.gramsPerUnit).toBe(100);
    expect(res.unitLabel).toBe('100g');
    expect(res.kcal).toBe(165);
    expect(res.protein).toBe(31);
    expect(res.fat).toBe(3.8);
    expect(res.carbs).toBe(0);
  });

  it('handles shorthand P/F/C and label-first formats', () => {
    expect(parseNutritionText('350 kcal, 25P, 12F, 35C')).toEqual({
      kcal: 350,
      protein: 25,
      fat: 12,
      carbs: 35
    });

    expect(parseNutritionText('Calories: 240, Protein: 18g, Fat: 8 to 10g, Carbs: 22g')).toEqual({
      kcal: 240,
      protein: 18,
      fat: 9,
      carbs: 22
    });
  });

  it('estimates calories when omitted from P/F/C', () => {
    const res = parseNutritionText('31g protein, 4g fat, 0g carbs');
    expect(res.protein).toBe(31);
    expect(res.fat).toBe(4);
    expect(res.carbs).toBe(0);
    expect(res.kcal).toBe(160);
    expect(res.kcalEstimated).toBe(true);
  });
});

describe('fast food & snacks dataset', () => {
  it('finds KFC, Lotte Choco Pie, pizza, and burgers via search', () => {
    expect(searchFoods(FOODS, 'kfc').length).toBeGreaterThanOrEqual(4);
    expect(searchFoods(FOODS, 'lotte choco pie')[0]?.id).toBe('sb_lotte_choco_pie');
    expect(searchFoods(FOODS, 'pizza').length).toBeGreaterThanOrEqual(4);
    expect(searchFoods(FOODS, 'burger').length).toBeGreaterThanOrEqual(4);
  });
});

describe('parseFoodsFromText', () => {
  it('sums macros for multi-item phrases like "2 idlis + 1 filter coffee"', () => {
    const res = parseFoodsFromText('2 idlis + 1 filter coffee', FOODS);
    expect(res).not.toBeNull();
    expect(res!.matchedCount).toBe(2);
    expect(res!.kcal).toBeGreaterThan(150);
    expect(res!.protein).toBeGreaterThan(4);
  });

  it('scales gram quantities by gramsPerUnit instead of serving count', () => {
    const single = parseFoodsFromText('1 idli', FOODS);
    const grams = parseFoodsFromText('200g idli', FOODS);
    expect(single).not.toBeNull();
    expect(grams).not.toBeNull();
    expect(grams!.gramsPerUnit).toBe(200);
    expect(grams!.kcal).toBeLessThan(single!.kcal * 6);
  });

  it('returns null when no food matches', () => {
    expect(parseFoodsFromText('unknown xyz', FOODS)).toBeNull();
  });
});
