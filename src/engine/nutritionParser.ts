import type { FoodItem } from '../types';
import { searchFoods } from './search';

export interface ParsedNutritionText {
  name?: string;
  unitLabel?: string;
  gramsPerUnit?: number;
  kcal?: number;
  protein?: number;
  fat?: number;
  carbs?: number;
  kcalEstimated?: boolean;
}

const NUM_OR_RANGE = String.raw`(\d+(?:\.\d+)?)(?:\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?))?`;

function parseNumOrRange(a: string, b?: string): number {
  const n1 = Number(a);
  if (!b) return Math.round(n1 * 10) / 10;
  const n2 = Number(b);
  return Math.round(((n1 + n2) / 2) * 10) / 10;
}

interface MatchResult {
  value: number;
  span: [number, number];
}

function matchFirst(text: string, patterns: RegExp[]): MatchResult | null {
  for (const re of patterns) {
    const m = re.exec(text);
    if (m) {
      return {
        value: parseNumOrRange(m[1], m[2]),
        span: [m.index, m.index + m[0].length]
      };
    }
  }
  return null;
}

/**
 * Extracts calories, protein, fat, carbs (and optional name/grams) from free-form text.
 * Supports ranges like "3.6–4 g of fat" by taking the midpoint.
 */
export function parseNutritionText(raw: string): ParsedNutritionText {
  const text = raw.trim();
  if (!text) return {};

  const kcalMatch = matchFirst(text, [
    new RegExp(`${NUM_OR_RANGE}\\s*(?:k?cals?|calories?)\\b`, 'i'),
    new RegExp(`\\b(?:calories?|k?cals?)\\s*[:=\\-]?\\s*${NUM_OR_RANGE}`, 'i')
  ]);

  const proteinMatch = matchFirst(text, [
    new RegExp(
      `${NUM_OR_RANGE}\\s*(?:g(?:rams?)?\\s*(?:of\\s+)?)?(?:protein|prot|pro|(?<=[\\d\\s])p)\\b`,
      'i'
    ),
    new RegExp(
      `\\b(?:protein|prot|pro|p)\\s*[:=\\-]?\\s*${NUM_OR_RANGE}\\s*(?:g(?:rams?)?)?\\b`,
      'i'
    )
  ]);

  const fatMatch = matchFirst(text, [
    new RegExp(
      `${NUM_OR_RANGE}\\s*(?:g(?:rams?)?\\s*(?:of\\s+)?)?(?:total\\s+)?(?:fats?|(?<=[\\d\\s])f)\\b`,
      'i'
    ),
    new RegExp(
      `\\b(?:total\\s+fat|fats?|f)\\s*[:=\\-]?\\s*${NUM_OR_RANGE}\\s*(?:g(?:rams?)?)?\\b`,
      'i'
    )
  ]);

  const carbsMatch = matchFirst(text, [
    new RegExp(
      `${NUM_OR_RANGE}\\s*(?:g(?:rams?)?\\s*(?:of\\s+)?)?(?:net\\s+)?(?:carbohydrates?|carbs?|(?<=[\\d\\s])c)\\b`,
      'i'
    ),
    new RegExp(
      `\\b(?:net\\s+carbs?|carbohydrates?|carbs?|c)\\s*[:=\\-]?\\s*${NUM_OR_RANGE}\\s*(?:g(?:rams?)?)?\\b`,
      'i'
    )
  ]);

  const spans = [kcalMatch, proteinMatch, fatMatch, carbsMatch]
    .filter((m): m is MatchResult => m !== null)
    .map((m) => m.span)
    .sort((a, b) => a[0] - b[0]);

  if (spans.length === 0) return {};

  // Strip matched nutrition phrases to see if a food name / serving weight remains
  let cursor = 0;
  let leftover = '';
  for (const [start, end] of spans) {
    if (start > cursor) leftover += ' ' + text.slice(cursor, start);
    cursor = Math.max(cursor, end);
  }
  if (cursor < text.length) leftover += ' ' + text.slice(cursor);

  leftover = leftover
    .replace(/\b(and|with|per|contains|has|macros?|nutrition)\b/gi, ' ')
    .replace(/[,:;|()\[\]–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let gramsPerUnit: number | undefined;
  let unitLabel: string | undefined;
  if (leftover) {
    const wt = /\b(\d+(?:\.\d+)?)\s*(g|grams?|ml)\b/i.exec(leftover);
    if (wt) {
      const val = Math.round(Number(wt[1]));
      if (val > 0) {
        gramsPerUnit = val;
        const unit = wt[2].toLowerCase().startsWith('ml') ? 'ml' : 'g';
        unitLabel = `${val}${unit}`;
        leftover = (leftover.slice(0, wt.index) + ' ' + leftover.slice(wt.index + wt[0].length))
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
  }

  const protein = proteinMatch?.value;
  const fat = fatMatch?.value;
  const carbs = carbsMatch?.value;

  let kcal = kcalMatch !== null ? Math.round(kcalMatch.value) : undefined;
  let kcalEstimated = false;
  if (kcal === undefined && (protein !== undefined || fat !== undefined || carbs !== undefined)) {
    kcal = Math.round((protein ?? 0) * 4 + (carbs ?? 0) * 4 + (fat ?? 0) * 9);
    kcalEstimated = true;
  }

  return {
    ...(leftover.length >= 2 ? { name: leftover } : {}),
    ...(unitLabel ? { unitLabel } : {}),
    ...(gramsPerUnit ? { gramsPerUnit } : {}),
    ...(kcal !== undefined ? { kcal } : {}),
    ...(protein !== undefined ? { protein } : {}),
    ...(fat !== undefined ? { fat } : {}),
    ...(carbs !== undefined ? { carbs } : {}),
    ...(kcalEstimated ? { kcalEstimated: true } : {})
  };
}

export interface ParsedFoodLookup {
  name: string;
  unitLabel: string;
  gramsPerUnit: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  matchedCount: number;
}

/**
 * Resolves natural-language food phrases (e.g. "2 idlis + 1 filter coffee")
 * against the local food library when explicit macros/calories are not given.
 */
export function parseFoodsFromText(raw: string, foods: FoodItem[]): ParsedFoodLookup | null {
  const parts = raw
    .split(/[+,;\n&]+|\band\b/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  let kcal = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let grams = 0;
  const labels: string[] = [];

  for (const part of parts) {
    const m = /^(\d+(?:\.\d+)?)\s*(?:(g|grams?|ml)\b|(?:x\s*))?(.+)$/i.exec(part);
    const rawAmount = m ? Math.max(0.1, Number(m[1])) : 1;
    const weightUnit = m?.[2]?.toLowerCase();
    const term = (m ? m[3] : part).replace(/^of\s+/i, '').trim();
    if (term.length < 2) continue;

    let hit = searchFoods(foods, term, 1)[0];
    if (!hit && /s$/i.test(term)) {
      hit = searchFoods(foods, term.replace(/e?s$/i, ''), 1)[0];
    }
    if (!hit) continue;

    const qty = weightUnit ? rawAmount / Math.max(1, hit.gramsPerUnit) : rawAmount;
    kcal += hit.kcal * qty;
    protein += hit.protein * qty;
    fat += hit.fat * qty;
    carbs += hit.carbs * qty;
    grams += hit.gramsPerUnit * qty;
    labels.push(
      weightUnit
        ? `${rawAmount}${weightUnit.startsWith('ml') ? 'ml' : 'g'} ${hit.name}`
        : qty === 1
          ? hit.name
          : `${qty}x ${hit.name}`
    );
  }

  if (labels.length === 0) return null;

  return {
    name: labels.join(' + '),
    unitLabel: labels.length === 1 ? '1 serving' : '1 combo',
    gramsPerUnit: Math.max(1, Math.round(grams)),
    kcal: Math.round(kcal),
    protein: Math.round(protein * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    matchedCount: labels.length
  };
}
