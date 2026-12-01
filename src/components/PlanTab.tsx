import { useEffect, useState } from 'preact/hooks';
import type { PlanConfig, UserProfile, WeightEntry } from '../types';
import { DEFAULT_PROFILE } from '../db/storage';
import {
  computeBaselineExpenditure,
  computeBmr,
  computeMacroTargets,
  computeTrendWeights
} from '../engine/analytics';
import { toDateKey } from '../engine/date';

interface Props {
  plan: PlanConfig;
  weights: WeightEntry[];
  onUpdatePlan: (next: PlanConfig) => void;
  onSaveWeight: (entry: WeightEntry) => Promise<void> | void;
  onRunCheckIn: () => void;
}

export function PlanTab({ plan, weights, onUpdatePlan, onSaveWeight, onRunCheckIn }: Props) {
  const trendPoints = computeTrendWeights(weights);
  const latestScale =
    weights.length > 0 ? [...weights].sort((a, b) => b.date.localeCompare(a.date))[0].weightKg : null;
  const currentTrend =
    trendPoints.length > 0
      ? trendPoints[trendPoints.length - 1].trendKg
      : (latestScale ?? plan.goalWeightKg + 2);

  const [weightInput, setWeightInput] = useState<string>(
    (latestScale ?? currentTrend).toFixed(1)
  );
  const [savedWeightToast, setSavedWeightToast] = useState<string | null>(null);

  useEffect(() => {
    if (latestScale !== null) {
      setWeightInput(latestScale.toFixed(1));
    }
  }, [latestScale]);

  const estWeeks =
    plan.goalType === 'maintain' || Math.abs(plan.rateKgPerWeek) < 0.05
      ? 0
      : Math.max(
          1,
          Math.ceil(Math.abs(plan.goalWeightKg - currentTrend) / Math.abs(plan.rateKgPerWeek))
        );

  const profile: UserProfile = plan.profile ?? DEFAULT_PROFILE;
  const [ageInput, setAgeInput] = useState<string>(String(profile.age));
  const [heightInput, setHeightInput] = useState<string>(String(profile.heightCm));
  const [goalWeightInput, setGoalWeightInput] = useState<string>(String(plan.goalWeightKg));
  const [manualCalInput, setManualCalInput] = useState<string>(
    String(plan.manualCalories ?? plan.targetCalories)
  );

  useEffect(() => {
    setAgeInput(String(profile.age));
  }, [profile.age]);

  useEffect(() => {
    setHeightInput(String(profile.heightCm));
  }, [profile.heightCm]);

  useEffect(() => {
    setGoalWeightInput(String(plan.goalWeightKg));
  }, [plan.goalWeightKg]);

  useEffect(() => {
    setManualCalInput(String(plan.manualCalories ?? plan.targetCalories));
  }, [plan.manualCalories, plan.targetCalories]);

  const bmr = computeBmr(profile, currentTrend);
  const baselineTdee = computeBaselineExpenditure(profile, currentTrend);

  const updateWithRecalc = (patch: Partial<PlanConfig>, overrideWeight?: number) => {
    const refW = overrideWeight ?? currentTrend;
    const merged: PlanConfig = { ...plan, ...patch };
    const nextExp = merged.profile
      ? computeBaselineExpenditure(merged.profile, refW)
      : merged.estimatedExpenditure;
    const targets = computeMacroTargets(nextExp, merged, refW, false);
    onUpdatePlan({ ...merged, estimatedExpenditure: nextExp, ...targets });
  };

  const updateProfile = (patch: Partial<UserProfile>) => {
    const nextProfile: UserProfile = { ...profile, ...patch };
    updateWithRecalc({ profile: nextProfile });
  };

  const handleSaveCurrentWeight = async (e: Event) => {
    e.preventDefault();
    const w = Math.round(Number(weightInput) * 100) / 100;
    if (!(w > 25 && w < 300)) return;
    await onSaveWeight({ date: toDateKey(), weightKg: w });
    updateWithRecalc({}, w);
    setSavedWeightToast(`Saved ${w.toFixed(1)} kg and updated diet targets`);
    setTimeout(() => setSavedWeightToast(null), 2500);
  };

  const recommendedProtein: PlanConfig['proteinLevel'] =
    profile.workoutType === 'strength' || profile.workoutType === 'mixed'
      ? plan.goalType === 'lose'
        ? 'high'
        : 'moderate'
      : 'moderate';

  const recommendedRate =
    plan.goalType === 'maintain'
      ? 0
      : plan.goalType === 'lose'
        ? -Math.min(0.6, Math.max(0.25, Math.round(currentTrend * 0.005 * 20) / 20))
        : profile.trainingExperience === 'beginner'
          ? 0.35
          : profile.trainingExperience === 'intermediate'
            ? 0.25
            : 0.15;

  const applyCoachPreset = () => {
    updateWithRecalc({
      style: 'coached',
      proteinLevel: recommendedProtein,
      rateKgPerWeek: recommendedRate,
      diet: profile.workoutType === 'cardio' ? 'balanced' : plan.diet
    });
    setSavedWeightToast('Applied Personal coach preset to your diet');
    setTimeout(() => setSavedWeightToast(null), 2500);
  };

  return (
    <div class="space-y-4 pb-24">
      <h1 class="text-2xl font-medium tracking-tight">Plan</h1>

      {/* Weekly Check-in Card */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] flex items-center justify-between gap-4">
        <div>
          <div class="text-sm font-medium">Weekly check-in</div>
          <div class="text-xs text-[var(--text-secondary)] mt-0.5">
            {plan.lastCheckInDate
              ? `Last updated ${plan.lastCheckInDate}`
              : 'Review your week and update targets'}
          </div>
        </div>
        <button
          onClick={() => {
            onRunCheckIn();
            setSavedWeightToast('Weekly check-in complete — targets updated');
            setTimeout(() => setSavedWeightToast(null), 2500);
          }}
          class="h-9 px-3.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0 transition-opacity duration-150 hover:opacity-90"
        >
          Check in
        </button>
      </div>

      {savedWeightToast && (
        <div
          role="status"
          class="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs font-medium shadow-lg animate-[toastIn_180ms_var(--ease-out)] whitespace-nowrap"
        >
          {savedWeightToast}
        </div>
      )}

      {/* Goal Section */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-4">
        <div class="text-sm font-medium">Goal</div>
        <div class="grid grid-cols-3 gap-2 tabular-nums">
          <div>
            <div class="text-xl font-medium">{currentTrend.toFixed(1)}</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Current / trend kg</div>
          </div>
          <div>
            <div class="text-xl font-medium">{plan.goalWeightKg.toFixed(1)}</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Goal kg</div>
          </div>
          <div>
            <div class="text-xl font-medium">{estWeeks > 0 ? `${estWeeks} wk` : '—'}</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Estimated</div>
          </div>
        </div>

        <form onSubmit={handleSaveCurrentWeight} class="flex items-end gap-2">
          <div class="flex-1">
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Current weight (kg)</label>
            <input
              type="number"
              step="0.1"
              min="25"
              max="300"
              value={weightInput}
              onInput={(e) => setWeightInput((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
            />
          </div>
          <button
            type="submit"
            class="px-4 h-10 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium"
          >
            Save
          </button>
        </form>

        <div>
          <label class="text-xs text-[var(--text-secondary)] block mb-1">Goal weight (kg)</label>
          <input
            type="number"
            inputMode="decimal"
            step="0.5"
            value={goalWeightInput}
            onInput={(e) => {
              const raw = (e.target as HTMLInputElement).value;
              setGoalWeightInput(raw);
              const n = Number(raw);
              if (raw !== '' && !Number.isNaN(n) && n >= 35 && n <= 300) {
                updateWithRecalc({ goalWeightKg: n });
              }
            }}
            onBlur={() => {
              const n = Number(goalWeightInput);
              const clamped =
                goalWeightInput === '' || Number.isNaN(n)
                  ? plan.goalWeightKg
                  : Math.max(35, Math.min(300, n));
              setGoalWeightInput(String(clamped));
              if (clamped !== plan.goalWeightKg) updateWithRecalc({ goalWeightKg: clamped });
            }}
            class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
          />
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Goal direction</div>
          <div class="grid grid-cols-3 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(['lose', 'maintain', 'gain'] as const).map((g) => (
              <button
                key={g}
                onClick={() =>
                  updateWithRecalc({
                    goalType: g,
                    rateKgPerWeek: g === 'lose' ? -0.35 : g === 'gain' ? 0.25 : 0
                  })
                }
                class={`py-1.5 rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                  plan.goalType === g
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {plan.goalType !== 'maintain' && (
          <div>
            <div class="flex justify-between text-xs text-[var(--text-secondary)] mb-1 tabular-nums">
              <span>Rate</span>
              <span>
                {plan.rateKgPerWeek > 0 ? '+' : ''}
                {plan.rateKgPerWeek.toFixed(2)} kg / week
              </span>
            </div>
            <input
              type="range"
              min={plan.goalType === 'lose' ? -0.8 : 0.1}
              max={plan.goalType === 'lose' ? -0.1 : 0.6}
              step="0.05"
              value={plan.rateKgPerWeek}
              onInput={(e) =>
                updateWithRecalc({ rateKgPerWeek: Number((e.target as HTMLInputElement).value) })
              }
              class="w-full accent-[var(--accent)]"
            />
          </div>
        )}
      </div>

      {/* Profile & Training History */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-4">
        <div class="flex items-center justify-between">
          <div class="text-sm font-medium">Profile & training</div>
          <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
            BMR {bmr} · Est. TDEE <span class="text-[var(--accent)] font-medium">{baselineTdee}</span>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div>
            <div class="text-xs text-[var(--text-secondary)] mb-1">Sex</div>
            <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)] h-10">
              {(['male', 'female'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => updateProfile({ sex: s })}
                  class={`rounded-lg text-xs font-medium transition-colors duration-150 ${
                    profile.sex === s
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {s === 'male' ? 'M' : 'F'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Age (yrs)</label>
            <input
              type="number"
              inputMode="numeric"
              min="13"
              max="95"
              value={ageInput}
              onInput={(e) => {
                const raw = (e.target as HTMLInputElement).value;
                setAgeInput(raw);
                const n = Number(raw);
                if (raw !== '' && !Number.isNaN(n) && n >= 13 && n <= 95) {
                  updateProfile({ age: Math.round(n) });
                }
              }}
              onBlur={() => {
                const n = Number(ageInput);
                const clamped =
                  ageInput === '' || Number.isNaN(n)
                    ? profile.age
                    : Math.max(13, Math.min(95, Math.round(n)));
                setAgeInput(String(clamped));
                if (clamped !== profile.age) updateProfile({ age: clamped });
              }}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
            />
          </div>

          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Height (cm)</label>
            <input
              type="number"
              inputMode="numeric"
              min="110"
              max="230"
              value={heightInput}
              onInput={(e) => {
                const raw = (e.target as HTMLInputElement).value;
                setHeightInput(raw);
                const n = Number(raw);
                if (raw !== '' && !Number.isNaN(n) && n >= 110 && n <= 230) {
                  updateProfile({ heightCm: Math.round(n) });
                }
              }}
              onBlur={() => {
                const n = Number(heightInput);
                const clamped =
                  heightInput === '' || Number.isNaN(n)
                    ? profile.heightCm
                    : Math.max(110, Math.min(230, Math.round(n)));
                setHeightInput(String(clamped));
                if (clamped !== profile.heightCm) updateProfile({ heightCm: clamped });
              }}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Activity & workouts / week</div>
          <div class="grid grid-cols-5 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['sedentary', '0×'],
                ['light', '1–2×'],
                ['moderate', '3–4×'],
                ['active', '5–6×'],
                ['athlete', 'Daily']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => updateProfile({ activityLevel: val })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  profile.activityLevel === val
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Workout type</div>
          <div class="grid grid-cols-4 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['strength', 'Strength'],
                ['cardio', 'Cardio'],
                ['mixed', 'Mixed'],
                ['none', 'None']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => updateProfile({ workoutType: val })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  profile.workoutType === val
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Training experience</div>
          <div class="grid grid-cols-3 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['beginner', 'Beginner'],
                ['intermediate', 'Intermediate'],
                ['advanced', 'Advanced']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => updateProfile({ trainingExperience: val })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  profile.trainingExperience === val
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Dietary preference</div>
          <div class="grid grid-cols-4 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['non_veg', 'Non-Veg'],
                ['eggetarian', 'Egg'],
                ['veg', 'Veg'],
                ['vegan', 'Vegan']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => updateProfile({ dietaryPreference: val })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  (profile.dietaryPreference ?? 'non_veg') === val
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label class="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
          <span>Workout vs. rest day carb cycling (±12%)</span>
          <input
            type="checkbox"
            checked={plan.carbCycling ?? true}
            onChange={(e) =>
              updateWithRecalc({ carbCycling: (e.target as HTMLInputElement).checked })
            }
            class="accent-[var(--accent)] w-4 h-4"
          />
        </label>
      </div>

      {/* Personal Coach Tailoring Card */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-[var(--text-primary)]">Personal coach</div>
          <button
            onClick={applyCoachPreset}
            class="px-3 py-1.5 rounded-[10px] bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[var(--accent)] text-[11px] font-medium transition-colors duration-150 hover:bg-[var(--accent)]/25"
          >
            Apply coach preset
          </button>
        </div>
        <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
          At <strong class="font-medium text-[var(--text-primary)]">{currentTrend.toFixed(1)} kg</strong> ({profile.trainingExperience}{' '}
          {profile.workoutType === 'none' ? 'lifestyle' : `${profile.workoutType} training`}), your
          estimated burn is <strong class="font-medium text-[var(--text-primary)]">{baselineTdee} kcal/day</strong>.{' '}
          {plan.goalType === 'lose'
            ? `Aim for ${recommendedRate.toFixed(2)} kg/wk with ${recommendedProtein} protein to retain lean mass.`
            : plan.goalType === 'gain'
              ? `Aim for +${recommendedRate.toFixed(2)} kg/wk to build muscle with minimal fat gain.`
              : `Maintain near ${baselineTdee} kcal/day with steady protein.`}
        </p>
        <p class="text-[11px] text-[var(--text-secondary)] leading-relaxed">
          South Indian tip: Hit your <strong class="font-medium text-[var(--text-primary)]">{plan.targetProtein}g</strong> protein target with
          Pesarattu, Egg Bhurji, Chicken Curry, Paneer, or Soya Chunks; keep rice to 1–2 katoris
          and use Home / Light oil on dosas.
        </p>
      </div>

      {/* Program Section */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-4">
        <div class="text-sm font-medium">Program</div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Style</div>
          <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(['coached', 'manual'] as const).map((s) => (
              <button
                key={s}
                onClick={() => updateWithRecalc({ style: s })}
                class={`py-1.5 rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                  plan.style === s
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {plan.style === 'manual' && (
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Manual daily calories</label>
            <input
              type="number"
              inputMode="numeric"
              value={manualCalInput}
              onInput={(e) => {
                const raw = (e.target as HTMLInputElement).value;
                setManualCalInput(raw);
                const n = Number(raw);
                if (raw !== '' && !Number.isNaN(n) && n >= 800 && n <= 8000) {
                  updateWithRecalc({ manualCalories: Math.round(n) });
                }
              }}
              onBlur={() => {
                const n = Number(manualCalInput);
                const fallback = plan.manualCalories ?? plan.targetCalories;
                const clamped =
                  manualCalInput === '' || Number.isNaN(n)
                    ? fallback
                    : Math.max(800, Math.min(8000, Math.round(n)));
                setManualCalInput(String(clamped));
                if (clamped !== fallback) updateWithRecalc({ manualCalories: clamped });
              }}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
            />
          </div>
        )}

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Diet</div>
          <div class="grid grid-cols-4 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['balanced', 'Balanced'],
                ['low-fat', 'Low-fat'],
                ['low-carb', 'Low-carb'],
                ['keto', 'Keto']
              ] as const
            ).map(([d, label]) => (
              <button
                key={d}
                onClick={() => updateWithRecalc({ diet: d })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  plan.diet === d
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Protein</div>
          <div class="grid grid-cols-4 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['low', 'Low'],
                ['moderate', 'Moderate'],
                ['high', 'High'],
                ['extra-high', 'Extra']
              ] as const
            ).map(([p, label]) => (
              <button
                key={p}
                onClick={() => updateWithRecalc({ proteinLevel: p })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  plan.proteinLevel === p
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Calorie floor</div>
          <div class="grid grid-cols-3 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                [1200, '1200 kcal'],
                [800, '800 kcal'],
                [0, 'None']
              ] as const
            ).map(([f, label]) => (
              <button
                key={f}
                onClick={() => updateWithRecalc({ calorieFloor: f })}
                class={`py-1.5 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                  plan.calorieFloor === f
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Computed Targets Summary */}
        <div class="grid grid-cols-4 gap-2 pt-3 border-t border-[var(--border)] text-center tabular-nums">
          <div>
            <div class="text-base font-medium">{plan.targetCalories}</div>
            <div class="text-[11px] text-[var(--text-secondary)]">kcal/day</div>
          </div>
          <div>
            <div class="text-base font-medium text-[#C86D6D]">{plan.targetProtein}g</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Protein</div>
          </div>
          <div>
            <div class="text-base font-medium text-[#D49B4B]">{plan.targetFat}g</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Fat</div>
          </div>
          <div>
            <div class="text-base font-medium text-[#5B9A6F]">{plan.targetCarbs}g</div>
            <div class="text-[11px] text-[var(--text-secondary)]">Carbs</div>
          </div>
        </div>
      </div>
    </div>
  );
}
