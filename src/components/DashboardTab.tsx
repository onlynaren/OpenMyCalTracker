import { useEffect, useState } from 'preact/hooks';
import type { AppSettings, DayMeta, LogEntry, PlanConfig, WeightEntry } from '../types';
import {
  computeAdaptiveExpenditure,
  computeFiberTarget,
  computeTrendWeights,
  getCycledDayTargets,
  getTrendDelta
} from '../engine/analytics';
import { addDays, formatShortDate, formatWeekdayShort, getWeekDates, toDateKey } from '../engine/date';
import { CalorieArcGauge, WeekBarChart, WeightSparkline, WeightTrendChart } from './Charts';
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
  const [backupDismissed, setBackupDismissed] = useState(false);

  const today = toDateKey();
  const weekDates = getWeekDates(today);
  const todayDayType = dayMeta.find((m) => m.date === today)?.dayType ?? 'rest';
  const todayTargets = getCycledDayTargets(plan, todayDayType);

  const kcalByDate = new Map<string, number>();
  const proteinByDate = new Map<string, number>();
  let todayProtein = 0;
  let todayFat = 0;
  let todayCarbs = 0;
  let todayFiber = 0;
  for (const l of logs) {
    kcalByDate.set(l.date, (kcalByDate.get(l.date) ?? 0) + l.kcal);
    proteinByDate.set(l.date, (proteinByDate.get(l.date) ?? 0) + l.protein);
    if (l.date === today) {
      todayProtein += l.protein;
      todayFat += l.fat;
      todayCarbs += l.carbs;
      todayFiber += l.fiber ?? 0;
    }
  }
  const todayWaterMl = dayMeta.find((m) => m.date === today)?.waterMl ?? 0;
  const fiberTarget = computeFiberTarget(todayTargets.targetCalories);

  const todayKcal = Math.round(kcalByDate.get(today) ?? 0);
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
  const weeklyBankDelta =
    loggedDays7 > 0 ? Math.round(last7Kcal - plan.targetCalories * loggedDays7) : 0;

  const sparkValues = [
    ...(settings.startWeightKg ? [settings.startWeightKg] : []),
    ...trendPoints.slice(-10).map((p) => p.trendKg)
  ];

  const handleExportWeeklyCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#090a0e';
    ctx.fillRect(0, 0, 720, 400);

    ctx.fillStyle = '#15171e';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(24, 24, 672, 352, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('OpenMyCalTracker · Weekly Summary', 52, 74);

    ctx.fillStyle = '#98989f';
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${formatShortDate(today)} · ${loggedDays7}d logged`, 52, 102);

    const tiles = [
      { label: '7-DAY AVG', value: loggedDays7 > 0 ? `${avgKcal7} kcal` : '—' },
      { label: 'PROTEIN AVG', value: loggedDays7 > 0 ? `${avgProtein7} g` : '—' },
      { label: 'WEIGHT TREND', value: latestTrend ? `${latestTrend.trendKg.toFixed(1)} kg` : '—' }
    ];
    tiles.forEach((t, i) => {
      const tx = 52 + i * 212;
      ctx.fillStyle = '#1e2029';
      ctx.beginPath();
      ctx.roundRect(tx, 134, 196, 128, 16);
      ctx.fill();
      ctx.fillStyle = '#98989f';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(t.label, tx + 18, 166);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(t.value, tx + 18, 214);
    });

    ctx.fillStyle = '#d1d1d6';
    ctx.font = '16px system-ui, -apple-system, sans-serif';
    const bankText =
      loggedDays7 > 0
        ? `Weekly bank: ${weeklyBankDelta > 0 ? '+' : ''}${weeklyBankDelta} kcal vs target`
        : 'Log 3+ days to see weekly energy balance';
    ctx.fillText(bankText, 52, 310);

    ctx.fillStyle = '#6e6e73';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.fillText('100% Offline · Local-only', 52, 344);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `openmycaltracker-week-${today}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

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

  const renderWeightForm = (submitLabel: string, compact = false) => (
    <form
      onSubmit={handleQuickWeightSubmit}
      class={
        compact
          ? 'card-surface rounded-2xl p-3 flex items-center gap-2'
          : 'bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] flex items-center gap-2'
      }
    >
      <input
        type="number"
        inputMode="decimal"
        step="0.1"
        placeholder={latestScale ? `Today's weight (last ${latestScale.weightKg} kg)` : "Today's weight (kg)"}
        value={weightInput}
        onInput={(e) => setWeightInput((e.target as HTMLInputElement).value)}
        autofocus={compact}
        class={`flex-1 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums ${
          compact ? 'h-11 md:h-9' : 'h-11'
        }`}
      />
      <button
        type="submit"
        class={`px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0 ${
          compact ? 'h-11 md:h-9' : 'h-11'
        }`}
      >
        {submitLabel}
      </button>
    </form>
  );

  if (detailView === 'weight') {
    const deltas = [3, 7, 14, 30, 90].map((d) => ({ days: d, res: getTrendDelta(trendPoints, d) }));
    return (
      <div class="space-y-4">
        <div class="flex items-center gap-2">
          <button
            onClick={() => setDetailView('none')}
            class="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm text-[var(--accent-text)] hover:opacity-80 transition-opacity duration-150"
            aria-label="Back to Dashboard"
          >
            <IconArrowLeft size={16} />
            <span>Back</span>
          </button>
          <h1 class="text-xl font-semibold tracking-tight text-[var(--text-primary)]">Weight trend</h1>
        </div>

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

        {renderWeightForm('Log weight')}

        {weightMsg && (
          <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3 py-2">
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
    const weighInWord = expenditure.weighIns === 1 ? 'weigh-in' : 'weigh-ins';
    const dayWord = expenditure.validLoggedDays === 1 ? 'day' : 'days';
    return (
      <div class="space-y-4">
        <div class="flex items-center gap-2">
          <button
            onClick={() => setDetailView('none')}
            class="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm text-[var(--accent-text)] hover:opacity-80 transition-opacity duration-150"
            aria-label="Back to Dashboard"
          >
            <IconArrowLeft size={16} />
            <span>Back</span>
          </button>
          <h1 class="text-xl font-semibold tracking-tight text-[var(--text-primary)]">Daily burn</h1>
        </div>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] grid grid-cols-3 gap-4">
          <div>
            <div class="text-xl font-medium tabular-nums">{expenditure.kcal} kcal</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Estimated burn</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">±{expenditure.confidenceRange}</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Confidence</div>
          </div>
          <div>
            <div class="text-xl font-medium tabular-nums">{expenditure.validLoggedDays}/21</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">Full log days</div>
          </div>
        </div>

        <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-2 text-sm">
          <h3 class="font-medium text-[var(--text-primary)]">How it works</h3>
          <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
            Your daily burn compares your logged food intake with your smoothed weight trend.
            Partially logged days are excluded so incomplete days never skew your estimate.
          </p>
          <p class="text-xs text-[var(--accent-text)]">
            {expenditure.isCalibrated
              ? `Calibrated from ${expenditure.validLoggedDays} logged ${dayWord} and ${expenditure.weighIns} ${weighInWord}.`
              : `Needs 10 full log days and 3 weigh-ins over 3 weeks (currently ${expenditure.validLoggedDays} ${dayWord}, ${expenditure.weighIns} ${weighInWord}).`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h1 class="text-2xl font-semibold tracking-tight">{formatShortDate(today)}</h1>
        <button
          onClick={() => setShowWeighIn((v) => !v)}
          class="min-h-[44px] md:min-h-[36px] px-3.5 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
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
            class="flex-1 h-11 md:h-9 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
          />
          <button
            type="submit"
            class="h-11 md:h-9 px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
          >
            Save
          </button>
        </form>
      )}

      {weightMsg && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3 py-2">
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
              : `${expenditure.validLoggedDays}/10 logged ${expenditure.validLoggedDays === 1 ? 'day' : 'days'} · ${expenditure.weighIns}/3 ${expenditure.weighIns === 1 ? 'weigh-in' : 'weigh-ins'}`}
          </div>
        </div>
        <button
          onClick={() => {
            onRunCheckIn();
            onNavigateTab('plan');
          }}
          class="min-h-[44px] md:min-h-[36px] px-3.5 rounded-[10px] bg-[var(--accent)] border border-[var(--border-strong)] text-[var(--accent-ink)] text-xs font-medium shrink-0 transition-opacity duration-150 hover:opacity-90 active:scale-[0.98]"
        >
          Review plan
        </button>
      </div>

      {/* Weekly / monthly backup nudge (inline above scroll fold) */}
      {backupWarning && !backupDismissed && (
        <div
          class={`card-surface rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
            backupWarning.level === 'monthly'
              ? 'border-[var(--warning)]/60 text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigateTab('more')}
            class="flex-1 text-left min-h-[36px] flex items-center justify-between gap-2"
          >
            <span>{backupWarning.text}</span>
            <span class="text-[var(--accent-text)] font-medium shrink-0">Export</span>
          </button>
          <button
            type="button"
            onClick={() => setBackupDismissed(true)}
            aria-label="Dismiss backup reminder"
            class="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ×
          </button>
        </div>
      )}

      {/* Hero Arc Gauge Card */}
      <button
        onClick={() => onNavigateTab('log')}
        class="w-full text-left card-surface rounded-3xl p-5 md:px-7 transition-colors duration-150 hover:bg-[var(--surface-raised)]/60 md:flex md:items-center md:justify-between md:gap-8"
      >
        <div class="md:w-[240px] shrink-0">
          <CalorieArcGauge eaten={todayKcal} target={todayTargets.targetCalories} />
        </div>
        <div class="hidden md:flex flex-col justify-center flex-1 space-y-2 border-l border-[var(--border)] pl-6">
          <div class="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-medium">
            {plan.carbCycling ? (todayDayType === 'workout' ? 'Workout day target' : 'Rest day target') : 'Daily target'}
          </div>
          <div class="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {todayTargets.targetCalories} kcal
          </div>
          <div class="text-xs text-[var(--text-secondary)] tabular-nums">
            {todayTargets.targetProtein}g protein · {todayTargets.targetCarbs}g carbs · {todayTargets.targetFat}g fat
          </div>
          <div class="text-xs text-[var(--accent-text)] font-medium pt-1">
            Open today&apos;s food log →
          </div>
        </div>
      </button>

      {/* Macro Bar */}
      <div class="card-surface rounded-2xl p-4 grid grid-cols-3 gap-3">
        {[
          { label: 'Carbs', val: Math.round(todayCarbs), target: todayTargets.targetCarbs, color: 'bg-[var(--macro-carbs)]' },
          { label: 'Protein', val: Math.round(todayProtein), target: todayTargets.targetProtein, color: 'bg-[var(--macro-protein)]' },
          { label: 'Fat', val: Math.round(todayFat), target: todayTargets.targetFat, color: 'bg-[var(--macro-fat)]' }
        ].map((m) => {
          const pct = m.target > 0 ? Math.min(100, (m.val / m.target) * 100) : 0;
          return (
            <div key={m.label} class="min-w-0">
              <div class="text-sm font-medium tabular-nums text-[var(--text-primary)]">
                {m.val} <span class="text-xs text-[var(--text-muted)] font-normal">/{m.target}g</span>
              </div>
              <div class="text-[11px] text-[var(--text-secondary)] mt-0.5">{m.label}</div>
              <div class="h-1.5 bg-[var(--surface-raised)] rounded-full mt-2 overflow-hidden">
                <div class={`h-full rounded-full ${m.color}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 2-Column Focal Row: This Week + Weight Trend */}
      <div class="grid grid-cols-2 gap-3">
        {(settings.showWeeklyChart ?? true) && (
          <div class="card-surface rounded-2xl p-4 flex flex-col justify-between">
            <div class="text-sm font-medium mb-1">This week</div>
            <WeekBarChart days={weekBars} target={todayTargets.targetCalories} />
            <div class="text-xs text-[var(--text-secondary)] tabular-nums mt-2">
              {todayTargets.targetCalories}{' '}
              <span class="text-[11px] text-[var(--text-muted)]">kcal target</span>
            </div>
            {weekBars.every((b) => b.kcal === 0) && (
              <button
                type="button"
                onClick={onOpenQuickLog}
                class="text-[11px] font-medium text-[var(--accent-text)] hover:underline mt-1 text-left"
              >
                + Log first meal
              </button>
            )}
          </div>
        )}

        <div
          class={`card-surface rounded-2xl p-4 flex flex-col justify-between ${
            (settings.showWeeklyChart ?? true) ? '' : 'col-span-2'
          }`}
        >
          <button onClick={() => setDetailView('weight')} class="text-left w-full flex-1 flex flex-col justify-start">
            <div class="flex items-center justify-between gap-1 w-full">
              <span class="text-sm font-medium">Weight trend</span>
              <IconChevronRight size={14} class="text-[var(--text-muted)] shrink-0" />
            </div>
            <div class="text-2xl font-semibold tracking-tight tabular-nums mt-3">
              {latestTrend ? `${latestTrend.trendKg.toFixed(1)}` : '—'}{' '}
              <span class="text-xs font-normal text-[var(--text-secondary)]">kg</span>
            </div>
            <div class="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
              {weekDelta
                ? `${weekDelta.change > 0 ? '+' : ''}${weekDelta.change.toFixed(1)} kg / 7d`
                : estWeeks > 0
                  ? `~${estWeeks} wk to goal`
                  : 'No weigh-ins'}
            </div>
            <WeightSparkline values={sparkValues} />
          </button>
          <button
            type="button"
            onClick={() => setShowWeighIn((v) => !v)}
            class="mt-3 h-8 px-3 rounded-full bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] self-start transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            {showWeighIn ? 'Close' : '+ Log'}
          </button>
        </div>
      </div>

      {showWeighIn && renderWeightForm('Save', true)}

      {/* Daily Burn & Balance Row */}
      <div class="grid grid-cols-2 gap-3">
        <button
          onClick={() => setDetailView('expenditure')}
          class="min-w-0 text-left card-surface rounded-2xl p-4 transition-colors duration-150 hover:bg-[var(--surface-raised)] flex flex-col justify-between"
        >
          <div class="flex items-center justify-between gap-1">
            <span class="eyebrow truncate">Daily burn</span>
            <IconChevronRight size={12} class="text-[var(--text-muted)] shrink-0" />
          </div>
          <div class="text-lg font-semibold tracking-tight tabular-nums mt-1.5 truncate">
            {expenditure.kcal} kcal
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
            {expenditure.isCalibrated ? `±${expenditure.confidenceRange} kcal/d` : 'Updating'}
          </div>
        </button>

        <div class="min-w-0 card-surface rounded-2xl p-4 flex flex-col justify-between">
          <div class="eyebrow truncate">7-day balance</div>
          <div class="text-lg font-semibold tracking-tight tabular-nums mt-1.5 truncate">
            {loggedDays7 >= 3 ? `${energyBalance > 0 ? '+' : ''}${energyBalance} kcal` : '—'}
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
            {loggedDays7 >= 3 ? `${targetPct}% target · ${avgProtein7}g P` : `${loggedDays7}/3 days logged`}
          </div>
        </div>
      </div>

      {/* Weekly Calorie Banking & Compliance Summary */}
      <div class="card-surface rounded-2xl p-4 space-y-2 text-xs tabular-nums">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[var(--text-secondary)]">Weekly bank ({loggedDays7}d)</span>
          <span class="text-[var(--text-primary)] font-medium">
            {loggedDays7 > 0
              ? `${weeklyBankDelta > 0 ? '+' : ''}${weeklyBankDelta} kcal vs target`
              : 'No recent logs'}
          </span>
        </div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
          <span class="text-[var(--text-secondary)]">
            Water {(todayWaterMl / 1000).toFixed(2)} L · Fiber {Math.round(todayFiber)}/{fiberTarget} g
          </span>
          <button
            type="button"
            onClick={handleExportWeeklyCard}
            class="px-2.5 py-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)] shrink-0"
          >
            Share PNG
          </button>
        </div>
      </div>
    </div>
  );
}
