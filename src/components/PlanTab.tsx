import { useEffect, useMemo, useState } from 'preact/hooks';
import type { PlanConfig, UserProfile, WeightEntry } from '../types';
import { DEFAULT_PROFILE } from '../db/storage';
import {
  computeBaselineExpenditure,
  computeBmr,
  computeMacroTargets,
  computeTrendWeights
} from '../engine/analytics';
import { parsePlanText } from '../engine/planParser';
import { toDateKey } from '../engine/date';
import { IconChevronDown, IconChevronRight } from './Icons';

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
  const [toast, setToast] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [showBodyDetails, setShowBodyDetails] = useState(false);
  const [showMacroTuning, setShowMacroTuning] = useState(false);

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

  useEffect(() => setAgeInput(String(profile.age)), [profile.age]);
  useEffect(() => setHeightInput(String(profile.heightCm)), [profile.heightCm]);
  useEffect(() => setGoalWeightInput(String(plan.goalWeightKg)), [plan.goalWeightKg]);
  useEffect(
    () => setManualCalInput(String(plan.manualCalories ?? plan.targetCalories)),
    [plan.manualCalories, plan.targetCalories]
  );

  const bmr = computeBmr(profile, currentTrend);
  const baselineTdee = computeBaselineExpenditure(profile, currentTrend);

  const parsedPreview = useMemo(
    () => (pasteText.trim() ? parsePlanText(pasteText, plan, currentTrend) : null),
    [pasteText, plan, currentTrend]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };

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
    if (!(w > 25 && w < 300)) {
      showToast('Enter a weight between 25 and 300 kg');
      return;
    }
    await onSaveWeight({ date: toDateKey(), weightKg: w });
    updateWithRecalc({}, w);
    showToast(`Saved ${w.toFixed(1)} kg and updated targets`);
  };

  const handleApplyPastedPlan = (e: Event) => {
    e.preventDefault();
    if (!parsedPreview || parsedPreview.detected.length === 0) {
      showToast('Could not detect calories, macros, or workout info in pasted text');
      return;
    }
    onUpdatePlan(parsedPreview.nextPlan);
    setPasteText('');
    showToast(`Applied AI plan (${parsedPreview.detected.slice(0, 3).join(' · ')})`);
  };

  const paceLabel =
    Math.abs(plan.rateKgPerWeek) <= 0.25
      ? 'Gentle'
      : Math.abs(plan.rateKgPerWeek) <= 0.45
        ? 'Steady'
        : 'Focused';

  return (
    <div class="space-y-4">
      <div class="flex items-baseline justify-between">
        <h1 class="text-2xl font-medium tracking-tight">Plan</h1>
        <span class="text-xs text-[var(--text-muted)] tabular-nums">
          {plan.lastCheckInDate ? `Checked in ${plan.lastCheckInDate}` : 'Auto-calculated'}
        </span>
      </div>

      {toast && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3.5 py-2.5">
          {toast}
        </div>
      )}

      {/* Top Contrast Target Summary */}
      <div class="bg-[#1C1F22] text-[#F2F4F7] rounded-3xl p-5 border border-[var(--border)] shadow-[var(--shadow-card)] space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-xs text-[#9EA4AE]">Your daily target</div>
            <div class="text-3xl font-semibold tabular-nums mt-0.5">
              {plan.targetCalories} <span class="text-sm font-normal text-[#9EA4AE]">kcal/day</span>
            </div>
            <div class="text-xs text-[#9EA4AE] mt-1 tabular-nums">
              {plan.goalType === 'maintain'
                ? `Maintain around ${currentTrend.toFixed(1)} kg`
                : `${plan.goalType === 'lose' ? 'Lose' : 'Gain'} ${Math.abs(plan.rateKgPerWeek).toFixed(2)} kg/wk · ${estWeeks > 0 ? `~${estWeeks} wk to ${plan.goalWeightKg.toFixed(1)} kg` : ''}`}
            </div>
          </div>
          <button
            onClick={() => {
              onRunCheckIn();
              showToast('Updated targets from recent intake & weight trend');
            }}
            class="h-10 px-4 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0 transition-opacity duration-150 hover:opacity-90"
          >
            Check in
          </button>
        </div>

        <div class="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 tabular-nums">
          <div>
            <div class="text-sm font-medium text-[#E5C365]">{plan.targetProtein}g</div>
            <div class="text-[11px] text-[#9EA4AE]">Protein</div>
          </div>
          <div>
            <div class="text-sm font-medium text-[#F2F4F7]">{plan.targetFat}g</div>
            <div class="text-[11px] text-[#9EA4AE]">Fat</div>
          </div>
          <div>
            <div class="text-sm font-medium text-[#5FB468]">{plan.targetCarbs}g</div>
            <div class="text-[11px] text-[#9EA4AE]">Carbs</div>
          </div>
        </div>
      </div>

      {/* Copy-Paste AI Workout & Diet Plan Bar */}
      <form
        onSubmit={handleApplyPastedPlan}
        class="card-surface rounded-2xl p-4 space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-sm font-medium">Paste AI workout &amp; diet plan</div>
            <div class="text-[11px] text-[var(--text-secondary)]">
              Paste text from ChatGPT, Gemini, or Claude to auto-set calories, macros, and workouts
            </div>
          </div>
        </div>
        <textarea
          rows={3}
          value={pasteText}
          onInput={(e) => setPasteText((e.target as HTMLTextAreaElement).value)}
          placeholder="e.g. Fat loss to 66 kg, 4x/wk strength, 1900 kcal, 140g protein, veg"
          class="w-full bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] resize-none"
        />
        {parsedPreview && parsedPreview.detected.length > 0 && (
          <div class="flex flex-wrap gap-1.5">
            {parsedPreview.detected.map((item) => (
              <span
                key={item}
                class="text-[11px] px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent-text)]"
              >
                {item}
              </span>
            ))}
          </div>
        )}
        <div class="flex justify-end gap-2">
          {pasteText && (
            <button
              type="button"
              onClick={() => setPasteText('')}
              class="h-9 px-3 rounded-full bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text-secondary)]"
            >
              Clear
            </button>
          )}
          <button
            type="submit"
            disabled={!pasteText.trim()}
            class="h-9 px-4 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium disabled:bg-[var(--surface-raised)] disabled:text-[var(--text-muted)] disabled:border disabled:border-[var(--border)] transition-colors duration-150"
          >
            Apply plan
          </button>
        </div>
      </form>

      {/* Simple Goal & Pace Card */}
      <div class="card-surface rounded-2xl p-4 space-y-4">
        <div class="text-sm font-medium">Goal &amp; pace</div>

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
              class={`py-2 rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                plan.goalType === g
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div class="grid grid-cols-2 gap-3 items-end">
          <form onSubmit={handleSaveCurrentWeight} class="space-y-1 min-w-0">
            <label class="text-xs text-[var(--text-secondary)] block">Current weight (kg)</label>
            <div class="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={weightInput}
                onInput={(e) => setWeightInput((e.target as HTMLInputElement).value)}
                class="w-full min-w-0 h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
              />
              <button
                type="submit"
                class="h-10 px-2.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-[11px] font-medium text-[var(--text-primary)] shrink-0"
              >
                Save
              </button>
            </div>
          </form>

          <div class="space-y-1 min-w-0">
            <label class="text-xs text-[var(--text-secondary)] block">Goal weight (kg)</label>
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
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        {plan.goalType !== 'maintain' && (
          <div>
            <div class="flex justify-between text-xs text-[var(--text-secondary)] mb-1.5 tabular-nums">
              <span>Weekly pace ({paceLabel})</span>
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

      {/* Collapsible Body & Training Details */}
      <div class="card-surface rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowBodyDetails((v) => !v)}
          class="w-full p-4 flex items-center justify-between text-left"
        >
          <div>
            <div class="text-sm font-medium">Body &amp; training details</div>
            <div class="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
              {profile.sex === 'male' ? 'M' : 'F'} · {profile.age} yrs · {profile.heightCm} cm · BMR{' '}
              {bmr} · TDEE {baselineTdee}
            </div>
          </div>
          {showBodyDetails ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        </button>

        {showBodyDetails && (
          <div class="px-4 pb-4 pt-2 border-t border-[var(--border)] space-y-4">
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
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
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
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Workouts per week</div>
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
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Workout style</div>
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
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Food preference</div>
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
          </div>
        )}
      </div>

      {/* Collapsible Advanced Macro Tuning */}
      <div class="card-surface rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMacroTuning((v) => !v)}
          class="w-full p-4 flex items-center justify-between text-left"
        >
          <div>
            <div class="text-sm font-medium">Macro &amp; diet tuning</div>
            <div class="text-xs text-[var(--text-secondary)] capitalize mt-0.5">
              {plan.style} · {plan.diet} · {plan.proteinLevel} protein
            </div>
          </div>
          {showMacroTuning ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        </button>

        {showMacroTuning && (
          <div class="px-4 pb-4 pt-2 border-t border-[var(--border)] space-y-4">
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
                  {s === 'coached' ? 'Auto-coached' : 'Manual calories'}
                </button>
              ))}
            </div>

            {plan.style === 'manual' && (
              <div>
                <label class="text-xs text-[var(--text-secondary)] block mb-1">
                  Manual daily calories
                </label>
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
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
                />
              </div>
            )}

            <div>
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Diet split</div>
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
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Protein level</div>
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
              <div class="text-xs text-[var(--text-secondary)] mb-1.5">Minimum calorie floor</div>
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

            <label class="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
              <span>Higher carbs on workout days (±12%)</span>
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
        )}
      </div>
    </div>
  );
}
