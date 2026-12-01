import { useEffect, useState } from 'preact/hooks';
import type { AppSettings, DayMeta, LogEntry, PlanConfig, WeightEntry } from '../types';
import {
  computeAdaptiveExpenditure,
  computeTrendWeights,
  getCycledDayTargets,
  getTrendDelta
} from '../engine/analytics';
import { addDays, formatShortDate, formatWeekdayShort, getWeekDates, toDateKey } from '../engine/date';
import { CalorieRing, WeekBarChart, WeightTrendChart } from './Charts';
import { IconArrowLeft, IconChevronRight } from './Icons';

interface Props {
  logs: LogEntry[];
  dayMeta: DayMeta[];
  weights: WeightEntry[];
  plan: PlanConfig;
  settings: AppSettings;
  onSaveWeight: (entry: WeightEntry) => Promise<void> | void;
  onRunCheckIn: () => void;
  onNavigateTab: (tab: 'dashboard' | 'log' | 'plan' | 'more') => void;
  onOpenQuickLog: () => void;
  resetKey?: number;
}

export function DashboardTab({
  logs,
  dayMeta,
  weights,
  plan,
  settings,
  onSaveWeight,
  onRunCheckIn,
  onNavigateTab,
  onOpenQuickLog,
  resetKey
}: Props) {
  const [detailView, setDetailView] = useState<'none' | 'weight' | 'expenditure'>('none');

  useEffect(() => {
    if (resetKey) setDetailView('none');
  }, [resetKey]);
  const [showWeighIn, setShowWeighIn] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightMsg, setWeightMsg] = useState<string | null>(null);

  const today = toDateKey();
  const weekDates = getWeekDates(today);
  const todayDayType = dayMeta.find((m) => m.date === today)?.dayType ?? 'rest';
  const todayTargets = getCycledDayTargets(plan, todayDayType);

  const kcalByDate = new Map<string, number>();
  const proteinByDate = new Map<string, number>();
  let todayProtein = 0;
  let todayFat = 0;
  let todayCarbs = 0;
  for (const l of logs) {
    kcalByDate.set(l.date, (kcalByDate.get(l.date) ?? 0) + l.kcal);
    proteinByDate.set(l.date, (proteinByDate.get(l.date) ?? 0) + l.protein);
    if (l.date === today) {
      todayProtein += l.protein;
      todayFat += l.fat;
      todayCarbs += l.carbs;
    }
  }

  const todayKcal = Math.round(kcalByDate.get(today) ?? 0);
  const remainingKcal = todayTargets.targetCalories - todayKcal;
  const weekBars = weekDates.map((d) => ({
    label: formatWeekdayShort(d),
    kcal: Math.round(kcalByDate.get(d) ?? 0),
    isToday: d === today
  }));

  const trendPoints = computeTrendWeights(weights);
  const latestTrend = trendPoints.length > 0 ? trendPoints[trendPoints.length - 1] : null;
  const latestScale = weights.length > 0 ? [...weights].sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  const weekDelta = getTrendDelta(trendPoints, 7);

  const currentWeightRef = latestTrend?.trendKg ?? latestScale?.weightKg ?? null;
  const estWeeks =
    currentWeightRef !== null && plan.goalType !== 'maintain' && Math.abs(plan.rateKgPerWeek) >= 0.05
      ? Math.max(1, Math.ceil(Math.abs(plan.goalWeightKg - currentWeightRef) / Math.abs(plan.rateKgPerWeek)))
      : 0;

  const expenditure = computeAdaptiveExpenditure(logs, dayMeta, weights, plan, today);

  let last7Kcal = 0;
  let last7Protein = 0;
  let loggedDays7 = 0;
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const k = kcalByDate.get(d) ?? 0;
    if (k > 0) {
      last7Kcal += k;
      last7Protein += proteinByDate.get(d) ?? 0;
      loggedDays7++;
    }
  }
  const avgKcal7 = loggedDays7 > 0 ? Math.round(last7Kcal / loggedDays7) : 0;
  const avgProtein7 = loggedDays7 > 0 ? Math.round(last7Protein / loggedDays7) : 0;
  const energyBalance = loggedDays7 > 0 ? avgKcal7 - expenditure.kcal : 0;
  const targetPct = plan.targetCalories > 0 ? Math.round((avgKcal7 / plan.targetCalories) * 100) : 0;

  const daysSinceBackup = settings.lastBackupAt
    ? Math.floor((Date.now() - settings.lastBackupAt) / 86_400_000)
    : null;
  const backupWarning =
    logs.length >= 7 && daysSinceBackup === null
      ? { level: 'weekly' as const, text: 'No backup saved yet — export weekly to protect your logs' }
      : daysSinceBackup !== null && daysSinceBackup >= 30
        ? { level: 'monthly' as const, text: `Last backup was ${daysSinceBackup} days ago — monthly export overdue` }
        : daysSinceBackup !== null && daysSinceBackup >= 7
          ? { level: 'weekly' as const, text: `Last backup was ${daysSinceBackup} days ago — weekly export due` }
          : null;

  const handleQuickWeightSubmit = async (e: Event) => {
    e.preventDefault();
    const w = Math.round(Number(weightInput) * 100) / 100;
    if (!(w > 20 && w < 300)) {
      setWeightMsg('Enter a weight between 20 and 300 kg');
      return;
    }
    await onSaveWeight({ date: today, weightKg: w });
    setWeightInput('');
    setShowWeighIn(false);
    setWeightMsg(`Saved ${w.toFixed(1)} kg for today`);
    window.setTimeout(() => setWeightMsg(null), 2500);
  };

  if (detailView === 'weight') {
    const deltas = [3, 7, 14, 30, 90].map((d) => ({ days: d, res: getTrendDelta(trendPoints, d) }));
    return (
      <div class="space-y-4 pb-24">
        <button
          onClick={() => setDetailView('none')}
          class="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <IconArrowLeft size={16} />
          <span class="text-lg font-medium text-[var(--text-primary)]">Weight trend</span>
        </button>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)]">
          <WeightTrendChart points={trendPoints.slice(-30)} height={160} />
          <div class="flex items-center justify-between mt-3 text-xs text-[var(--text-secondary)]">
            <div class="flex items-center gap-4">
              <span class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-sm bg-[var(--accent)] inline-block" /> Trend weight
              </span>
              <span class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-[var(--text-secondary)] inline-block" /> Scale weight
              </span>
            </div>
            {estWeeks > 0 && (
              <span class="tabular-nums text-[var(--text-muted)]">~{estWeeks} wk to goal</span>
            )}
          </div>
        </div>

        <form
          onSubmit={handleQuickWeightSubmit}
          class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] flex items-center gap-2"
        >
          <input
            type="number"
            step="0.1"
            placeholder={latestScale ? `Today's weight (last ${latestScale.weightKg} kg)` : "Today's weight (kg)"}
            value={weightInput}
            onInput={(e) => setWeightInput((e.target as HTMLInputElement).value)}
            class="flex-1 h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
          />
          <button
            type="submit"
            class="h-10 px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
          >
            Log weight
          </button>
        </form>

        {weightMsg && (
          <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs rounded-xl px-3 py-2">
            {weightMsg}
          </div>
        )}

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] grid grid-cols-3 gap-4">
          <div>
            <div class="text-xl font-medium tabular-nums">
              {latestTrend ? `${latestTrend.trendKg.toFixed(1)} kg` : '—'}
            </div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Trend</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">
              {latestScale ? `${latestScale.weightKg.toFixed(1)} kg` : '—'}
            </div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Latest weigh-in</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">
              {weekDelta ? `${weekDelta.change > 0 ? '+' : ''}${weekDelta.change.toFixed(1)} kg` : '—'}
            </div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">7-day change</div>
          </div>
        </div>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)]">
          <h3 class="text-sm font-medium mb-3">Trend weight change</h3>
          <div class="space-y-2 text-sm">
            <div class="grid grid-cols-3 text-xs text-[var(--text-secondary)] pb-2 border-b border-[var(--border)]">
              <span>Over</span>
              <span class="text-right">Change</span>
              <span class="text-right">Per week</span>
            </div>
            {deltas.map(({ days, res }) => (
              <div key={days} class="grid grid-cols-3 tabular-nums py-0.5">
                <span class="text-[var(--text-secondary)]">{days} days</span>
                <span class="text-right">{res ? `${res.change.toFixed(2)} kg` : '—'}</span>
                <span class="text-right text-[var(--text-secondary)]">
                  {res ? `${res.perWeek.toFixed(2)} kg` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (detailView === 'expenditure') {
    return (
      <div class="space-y-4 pb-24">
        <button
          onClick={() => setDetailView('none')}
          class="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <IconArrowLeft size={16} />
          <span class="text-lg font-medium text-[var(--text-primary)]">Expenditure</span>
        </button>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] grid grid-cols-3 gap-4">
          <div>
            <div class="text-xl font-medium tabular-nums">{expenditure.kcal} kcal</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Current TDEE</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">±{expenditure.confidenceRange}</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Likely range</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">{expenditure.validLoggedDays}/21</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Normal days</div>
          </div>
        </div>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-2 text-sm">
          <h3 class="font-medium text-[var(--text-primary)]">How it's estimated</h3>
          <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
            The estimate compares your normal logged calorie intake with your smoothed EWMA weight
            trend. Partially logged days are excluded so incomplete logs never skew your burn rate.
          </p>
          <p class="text-xs text-[var(--accent)]">
            {expenditure.isCalibrated
              ? `Calibrated from ${expenditure.validLoggedDays} logged days and ${expenditure.weighIns} weigh-ins.`
              : `Needs at least 10 normal logged days & 3 weigh-ins in 21 days (currently ${expenditure.validLoggedDays} days, ${expenditure.weighIns} weigh-ins).`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div class="space-y-4 pb-24">
      <div class="flex items-center justify-between gap-2">
        <h1 class="text-2xl font-medium tracking-tight">{formatShortDate(today)}</h1>
        <button
          onClick={() => setShowWeighIn((v) => !v)}
          class="h-8 px-3 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          {showWeighIn ? 'Cancel' : 'Log weight'}
        </button>
      </div>

      {showWeighIn && (
        <form
          onSubmit={handleQuickWeightSubmit}
          class="bg-[var(--surface)] rounded-2xl p-3 border border-[var(--border)] flex items-center gap-2"
        >
          <input
            type="number"
            step="0.1"
            placeholder={latestScale ? `Today's weight (last ${latestScale.weightKg} kg)` : "Today's weight (kg)"}
            value={weightInput}
            onInput={(e) => setWeightInput((e.target as HTMLInputElement).value)}
            autofocus
            class="flex-1 h-9 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
          />
          <button
            type="submit"
            class="h-9 px-3.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
          >
            Save
          </button>
        </form>
      )}

      {weightMsg && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs rounded-xl px-3 py-2">
          {weightMsg}
        </div>
      )}

      {/* Weekly Check-in Banner */}
      <div class="card-surface rounded-2xl p-4 flex items-center justify-between gap-4">
        <div>
          <div class="text-sm font-medium">
            {expenditure.isCalibrated ? 'Weekly check-in ready' : 'Building your baseline'}
          </div>
          <div class="text-xs text-[var(--text-secondary)] mt-0.5">
            {expenditure.isCalibrated
              ? 'Review your week and update targets'
              : `${expenditure.validLoggedDays}/10 logged days · ${expenditure.weighIns}/3 weigh-ins`}
          </div>
        </div>
        <button
          onClick={() => {
            onRunCheckIn();
            onNavigateTab('plan');
          }}
          class="h-9 px-3.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0 transition-opacity duration-150 hover:opacity-90 active:scale-[0.98]"
        >
          Check in
        </button>
      </div>

      {/* Hero Today Ring Card */}
      <button
        onClick={() => onNavigateTab('log')}
        class="w-full text-left card-hero rounded-2xl p-5 space-y-4 transition-colors duration-150 hover:border-[var(--accent)]/40"
      >
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            <CalorieRing eaten={todayKcal} target={todayTargets.targetCalories} size={84} />
            <div>
              <div class="flex items-center gap-2">
                <span class="eyebrow">Today&apos;s intake</span>
                {plan.carbCycling && (
                  <span class="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--bg)]/70 border border-[var(--border)] text-[var(--text-secondary)]">
                    {todayDayType === 'workout' ? 'Workout day' : 'Rest day'}
                  </span>
                )}
              </div>
              <div class="text-3xl font-semibold tracking-tight tabular-nums mt-1">
                {remainingKcal >= 0 ? remainingKcal : Math.abs(remainingKcal)}
                <span class="text-sm font-normal text-[var(--text-secondary)] ml-1.5">
                  {remainingKcal >= 0 ? 'kcal left' : 'kcal over'}
                </span>
              </div>
              <div class="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                {todayKcal} / {todayTargets.targetCalories} kcal eaten
              </div>
            </div>
          </div>
          <IconChevronRight size={16} class="text-[var(--text-muted)] shrink-0" />
        </div>

        {/* Macro Mini-Bars */}
        <div class="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border)]">
          {[
            { label: 'Protein', val: Math.round(todayProtein), target: todayTargets.targetProtein, color: 'bg-[#C86D6D]' },
            { label: 'Fat', val: Math.round(todayFat), target: todayTargets.targetFat, color: 'bg-[#D49B4B]' },
            { label: 'Carbs', val: Math.round(todayCarbs), target: todayTargets.targetCarbs, color: 'bg-[#5B9A6F]' }
          ].map((m) => {
            const pct = m.target > 0 ? Math.min(100, (m.val / m.target) * 100) : 0;
            return (
              <div key={m.label}>
                <div class="flex items-baseline justify-between text-[11px] tabular-nums">
                  <span class="text-[var(--text-secondary)]">{m.label}</span>
                  <span class="text-[var(--text-primary)] font-medium">
                    {m.val}<span class="text-[var(--text-muted)] font-normal">/{m.target}g</span>
                  </span>
                </div>
                <div class="h-1.5 bg-[var(--bg)] rounded-full mt-1.5 overflow-hidden">
                  <div class={`h-full rounded-full transition-all duration-500 ${m.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </button>

      {/* Focal Moment: This Week Chart */}
      {(settings.showWeeklyChart ?? true) && (
        <div class="card-surface rounded-2xl p-4">
          <div class="flex items-baseline justify-between mb-2">
            <div class="eyebrow">This week</div>
            <div class="text-xs text-[var(--text-muted)] tabular-nums">
              Target {todayTargets.targetCalories} kcal
            </div>
          </div>
          <WeekBarChart days={weekBars} target={todayTargets.targetCalories} />
          {weekBars.every((b) => b.kcal === 0) && (
            <div class="flex items-center justify-center gap-2 mt-3 pt-2 border-t border-[var(--border)]">
              <span class="text-[11px] text-[var(--text-muted)]">No meals logged this week</span>
              <button
                type="button"
                onClick={onOpenQuickLog}
                class="text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                Log your first meal
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact 3-Stat Row */}
      <div class="grid grid-cols-3 gap-3">
        <button
          onClick={() => setDetailView('expenditure')}
          class="text-left card-surface rounded-2xl p-4 transition-colors duration-150 hover:bg-[var(--surface-raised)]"
        >
          <div class="eyebrow">Expenditure</div>
          <div class="text-lg font-semibold tracking-tight tabular-nums mt-1.5">
            {expenditure.kcal} <span class="text-xs font-normal text-[var(--text-secondary)]">kcal</span>
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
            {expenditure.isCalibrated ? `±${expenditure.confidenceRange} kcal` : 'kcal/day · Updating'}
          </div>
        </button>

        <button
          onClick={() => setDetailView('weight')}
          class="text-left card-surface rounded-2xl p-4 transition-colors duration-150 hover:bg-[var(--surface-raised)]"
        >
          <div class="eyebrow">Weight trend</div>
          <div class="text-lg font-semibold tracking-tight tabular-nums mt-1.5">
            {latestTrend ? `${latestTrend.trendKg.toFixed(1)} kg` : '—'}
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            {weekDelta
              ? `${weekDelta.change > 0 ? '+' : ''}${weekDelta.change.toFixed(1)} kg / 7d`
              : estWeeks > 0
                ? `~${estWeeks} wk to goal`
                : 'No weigh-ins'}
          </div>
        </button>

        <div class="card-surface rounded-2xl p-4">
          <div class="eyebrow">7-day balance</div>
          <div class="text-lg font-semibold tracking-tight tabular-nums mt-1.5">
            {loggedDays7 >= 3 ? `${energyBalance > 0 ? '+' : ''}${energyBalance}` : '—'}
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
            {loggedDays7 >= 3 ? 'kcal/day avg' : `${loggedDays7}/3 days logged`}
          </div>
        </div>
      </div>

      {/* 7-Day Adherence Summary */}
      <div class="card-surface rounded-2xl p-4 flex items-center justify-between text-xs tabular-nums">
        <span class="text-[var(--text-secondary)]">7-day average</span>
        <span class="text-[var(--text-primary)] font-medium">
          {loggedDays7 > 0 ? `${targetPct}% of calorie target` : 'No recent logs'} · Protein{' '}
          {avgProtein7} / {plan.targetProtein} g
        </span>
      </div>

      {/* Weekly / monthly backup warning */}
      {backupWarning && (
        <button
          onClick={() => onNavigateTab('more')}
          class={`w-full text-left bg-[var(--surface)] rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 text-xs transition-colors duration-150 ${
            backupWarning.level === 'monthly'
              ? 'border-[var(--warning)]/60 text-[var(--text-primary)]'
              : 'border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span>{backupWarning.text}</span>
          <span class="text-[var(--accent)] font-medium shrink-0">Export</span>
        </button>
      )}
    </div>
  );
}
