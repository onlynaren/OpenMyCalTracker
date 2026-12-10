import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('src/data/indianFoods.json');
const raw = fs.readFileSync(filePath, 'utf8');
const foods = JSON.parse(raw);

if (!Array.isArray(foods) || foods.length < 100) {
  console.error(`Expected >= 100 food entries, got ${foods.length}`);
  process.exit(1);
}

const ids = new Set();
const errors = [];

for (const f of foods) {
  if (!f.id || ids.has(f.id)) errors.push(`Duplicate or missing id: ${f.id}`);
  ids.add(f.id);
  if (!f.name || !f.unitLabel || !(f.gramsPerUnit > 0)) {
    errors.push(`Invalid metadata on ${f.id}`);
  }
  for (const k of ['kcal', 'protein', 'carbs', 'fat']) {
    if (typeof f[k] !== 'number' || f[k] < 0) errors.push(`Negative/missing ${k} on ${f.id}`);
  }
  const expected = f.protein * 4 + f.carbs * 4 + f.fat * 9;
  const diff = Math.abs(f.kcal - expected);
  const tolerance = Math.max(18, expected * 0.14);
  if (diff > tolerance) {
    errors.push(
      `Macro mismatch on ${f.id} (${f.name}): kcal=${f.kcal}, 4P+4C+9F=${expected.toFixed(1)}`
    );
  }
}

if (errors.length > 0) {
  console.error('Food dataset validation failed:\n' + errors.join('\n'));
  process.exit(1);
}

const androidPath = path.resolve('android/app/src/main/assets/indianFoods.json');
if (fs.existsSync(androidPath)) {
  const androidFoods = JSON.parse(fs.readFileSync(androidPath, 'utf8'));
  if (JSON.stringify(androidFoods) !== JSON.stringify(foods)) {
    console.error(
      `Android food dataset (${androidFoods.length}) differs from web dataset (${foods.length}).`
    );
    process.exit(1);
  }
}

console.log(`Validated ${foods.length} Indian food entries successfully.`);
