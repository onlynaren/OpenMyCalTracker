import type { DietaryPreference, FoodItem, LogEntry, PrepStyle } from '../types';

export function scaleMacros(
  food: FoodItem,
  quantity: number,
  prepStyle: PrepStyle
): { kcal: number; protein: number; carbs: number; fat: number; fiber: number } {
  const applyPrep = food.prepScalable && prepStyle !== 'standard';
  const kcalFactor = applyPrep ? (prepStyle === 'home' ? 0.85 : 1.25) : 1;
  const fatFactor = applyPrep ? (prepStyle === 'home' ? 0.65 : 1.45) : 1;

  const protein = Math.round(food.protein * quantity * 10) / 10;
  const carbs = Math.round(food.carbs * quantity * 10) / 10;
  const fat = Math.round(food.fat * quantity * fatFactor * 10) / 10;
  const fiber = Math.round((food.fiber ?? 0) * quantity * 10) / 10;
  const kcal = Math.round(food.kcal * quantity * kcalFactor);

  return { kcal, protein, carbs, fat, fiber };
}

export function scaleMacrosByGrams(
  food: FoodItem,
  grams: number,
  prepStyle: PrepStyle
): { kcal: number; protein: number; carbs: number; fat: number; fiber: number } {
  const qty = food.gramsPerUnit > 0 ? grams / food.gramsPerUnit : 1;
  return scaleMacros(food, qty, prepStyle);
}

const NON_VEG_RE = /\b(chicken|mutton|fish|prawn|lamb|kozhi|meen|eral|karimeen)\b/i;
const EGG_RE = /\b(egg|omelette|muttai|anda)\b/i;
const DAIRY_RE = /\b(paneer|curd|milk|ghee|butter|cheese|yogurt|payasam|jamun|mysore pak)\b/i;

export function matchesDiet(food: FoodItem, pref: DietaryPreference = 'non_veg'): boolean {
  if (pref === 'non_veg') return true;
  const text = `${food.name} ${(food.aliases ?? []).join(' ')}`;
  if (NON_VEG_RE.test(text)) return false;
  if (pref === 'eggetarian') return true;
  if (EGG_RE.test(text)) return false;
  if (pref === 'veg') return true;
  return !DAIRY_RE.test(text);
}

export interface MealSuggestion {
  food: FoodItem;
  grams: number;
  macros: { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
}

export function suggestRemainingFoods(
  foods: FoodItem[],
  remaining: { kcal: number; protein: number; carbs: number; fat: number },
  pref: DietaryPreference = 'non_veg',
  limit = 4
): MealSuggestion[] {
  if (remaining.kcal < 60) return [];
  const needProtein = remaining.protein > 12;
  const needCarbs = remaining.carbs > 20;

  const candidates: Array<{ suggestion: MealSuggestion; score: number }> = [];
  for (const f of foods) {
    if (!matchesDiet(f, pref) || f.kcal <= 0 || f.gramsPerUnit <= 0) continue;
    // Pick a gram portion that fits within remaining calories and realistic serving bounds
    const maxGrams = Math.min(250, Math.max(f.gramsPerUnit * 2, 100));
    const rawGrams = Math.round(((remaining.kcal * 0.65) / f.kcal) * f.gramsPerUnit);
    const grams = Math.max(20, Math.min(maxGrams, Math.round(rawGrams / 10) * 10));
    const macros = scaleMacrosByGrams(f, grams, 'standard');
    if (macros.kcal > remaining.kcal + 40) continue;

    let score = 0;
    if (needProtein) score += macros.protein * 3;
    if (needCarbs) score += macros.carbs * 0.8;
    score -= Math.abs(remaining.kcal * 0.5 - macros.kcal) * 0.05;
    if (macros.fat <= remaining.fat + 8) score += 10;

    candidates.push({ suggestion: { food: f, grams, macros }, score });
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((c) => c.suggestion);
}

export function searchFoods(foods: FoodItem[], query: string, limit = 40): FoodItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return foods.slice(0, limit);

  const tokens = q.split(/\s+/).filter(Boolean);
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRe = new RegExp(`\\b${escapedQ}\\b`);
  const scored: Array<{ food: FoodItem; score: number }> = [];

  for (const food of foods) {
    const name = food.name.toLowerCase();
    const aliases = (food.aliases ?? []).map((a) => a.toLowerCase());
    const haystack = [name, ...aliases].join(' ');

    if (!tokens.every((t) => haystack.includes(t))) continue;

    let score = 0;
    if (wordRe.test(name)) score += 120;
    else if (aliases.some((a) => wordRe.test(a))) score += 100;
    else if (name.startsWith(q)) score += 80;
    else if (aliases.some((a) => a.startsWith(q))) score += 60;
    else if (name.includes(q)) score += 40;
    else score += 15;

    if (food.isCustom) score += 15;
    scored.push({ food, score });
  }

  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  return scored.slice(0, limit).map((s) => s.food);
}

export function getFrequentFoods(
  logs: LogEntry[],
  foodsById: Map<string, FoodItem>,
  limit = 12
): FoodItem[] {
  const counts = new Map<string, { count: number; lastSeen: number }>();
  for (const l of logs) {
    if (!foodsById.has(l.foodId)) continue;
    const prev = counts.get(l.foodId);
    counts.set(l.foodId, {
      count: (prev?.count ?? 0) + 1,
      lastSeen: Math.max(prev?.lastSeen ?? 0, l.createdAt)
    });
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].lastSeen - a[1].lastSeen)
    .slice(0, limit)
    .map(([id]) => foodsById.get(id)!)
    .filter(Boolean);
}
