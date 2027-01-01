import { useEffect, useMemo, useState } from 'preact/hooks';
import type {
  AppSettings,
  DayMeta,
  DayStatus,
  DayType,
  FoodItem,
  LogEntry,
  PlanConfig
} from '../types';
import { computeFiberTarget, getCycledDayTargets } from '../engine/analytics';
import { suggestRemainingFoods } from '../engine/search';
import {
  addDays,
  formatHour,
  formatShortDate,
  formatWeekdayShort,
  getWeekDates,
  parseDateKey,
  toDateKey
} from '../engine/date';
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCopy,
  IconDroplet,
  IconDumbbell,
  IconPlus,
  IconTimer
} from './Icons';

interface Props {
  selectedDate: string;
  onSelectDate: (d: string) => void;
  logs: LogEntry[];
  dayMeta: DayMeta[];
  plan: PlanConfig;
  allFoods: FoodItem[];
  settings: AppSettings;
  onUpdateLog: (entry: LogEntry) => void;
  onDeleteLog: (id: string) => void;
  onRestoreLogs: (entries: LogEntry[]) => void;
  onSaveRecipe: (name: string, items: LogEntry[]) => void;
  onSetDayStatus: (date: string, status: DayStatus) => void;
  onUpdateDayMeta: (date: string, patch: Partial<DayMeta>) => void;
  onToggleFast: () => void;
  onSetFastingGoal: (hours: number) => void;
  onLogSuggestion: (food: FoodItem, grams: number, hour: number) => void;
  onCopyDay: (fromDate: string, toDate: string) => void;
  onCopyHourMeal: (fromDate: string, fromHour: number, toDate: string, toHour: number) => void;
  onOpenQuickLog: (hour: number) => void;
}

const TIMELINE_HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 6 AM .. 11 PM
const COMPACT_ANCHOR_HOURS = new Set([8, 13, 17, 20]);

export function LogTab({
  selectedDate,
  onSelectDate,
  logs,
  dayMeta,
  plan,
  allFoods,
  settings,
  onUpdateLog,
  onDeleteLog,
  onRestoreLogs,
  onSaveRecipe,
  onSetDayStatus,
  onUpdateDayMeta,
  onToggleFast,
  onSetFastingGoal,
  onLogSuggestion,
  onCopyDay,
  onCopyHourMeal,
  onOpenQuickLog
}: Props) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [undoDelete, setUndoDelete] = useState<{ label: string; items: LogEntry[] } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showAllHours, setShowAllHours] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState<string | null>(null);
  const today = toDateKey();
  const weekDates = getWeekDates(selectedDate);

  const dayLogs = logs.filter((l) => l.date === selectedDate);
  const loggedHours = new Set(dayLogs.map((l) => l.hour));
  const earlyHours = new Set(dayLogs.filter((l) => l.hour < 6).map((l) => l.hour));
  const currentHour = new Date().getHours();
  const visibleHours = showAllHours
    ? Array.from({ length: 24 }, (_, i) => i)
    : [
        ...Array.from(earlyHours).sort((a, b) => a - b),
        ...TIMELINE_HOURS.filter(
          (h) =>
            loggedHours.has(h) ||
            COMPACT_ANCHOR_HOURS.has(h) ||
            (selectedDate === today && h === currentHour)
        )
      ];
  const totals = dayLogs.reduce(
    (acc, l) => ({
      kcal: acc.kcal + l.kcal,
      protein: acc.protein + l.protein,
      fat: acc.fat + l.fat,
      carbs: acc.carbs + l.carbs,
      fiber: acc.fiber + (l.fiber ?? 0)
    }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 }
  );

  const meta = dayMeta.find((m) => m.date === selectedDate);
  const currentStatus: DayStatus = meta?.status ?? 'normal';
  const dayType: DayType = meta?.dayType ?? 'rest';
  const waterMl = meta?.waterMl ?? 0;

  const dayTargets = getCycledDayTargets(plan, dayType);
  const fiberTarget = computeFiberTarget(dayTargets.targetCalories);

  const suggestions = useMemo(
    () =>
      suggestRemainingFoods(
        allFoods,
        {
          kcal: dayTargets.targetCalories - totals.kcal,
          protein: dayTargets.targetProtein - totals.protein,
          carbs: dayTargets.targetCarbs - totals.carbs,
          fat: dayTargets.targetFat - totals.fat
        },
        plan.profile?.dietaryPreference ?? 'non_veg',
        4
      ),
    [allFoods, dayTargets, totals, plan.profile?.dietaryPreference]
  );

  const fastingStart = settings.fastingStartAt ?? null;
  const fastingGoalHrs = settings.fastingGoalHours ?? 16;

  useEffect(() => {
    if (!fastingStart) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [fastingStart]);

  const elapsedHrs = fastingStart
    ? Math.max(0, (nowMs - fastingStart) / 3_600_000)
    : 0;

  const deleteWithUndo = (label: string, items: LogEntry[]) => {
    items.forEach((i) => onDeleteLog(i.id));
    setUndoDelete({ label, items });
    window.setTimeout(() => {
      setUndoDelete((curr) => (curr?.items === items ? null : curr));
    }, 5000);
  };

  const kcalByDate = new Map<string, number>();
  for (const l of logs) kcalByDate.set(l.date, (kcalByDate.get(l.date) ?? 0) + l.kcal);

  const toggleGroup = (gid: string) =>
    setExpandedGroups((prev) => ({ ...prev, [gid]: !prev[gid] }));

  return (
    <div class="space-y-4">
      {/* Header */}
      <div class="flex items-center justify-between gap-2">
        <h1 class="text-2xl font-semibold tracking-tight">
          {selectedDate === today ? `Today · ${formatShortDate(today)}` : formatShortDate(selectedDate)}
        </h1>
        <div class="flex items-center gap-1.5">
          <button
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            class="w-11 h-11 md:w-9 md:h-9 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150"
            aria-label="Previous day"
          >
            <IconChevronLeft size={16} />
          </button>
          {selectedDate !== today && (
            <button
              onClick={() => onSelectDate(today)}
              class="px-3.5 h-11 md:h-9 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]"
            >
              Today
            </button>
          )}
          <button
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            class="w-11 h-11 md:w-9 md:h-9 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150"
            aria-label="Next day"
          >
            <IconChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* 7-day Week Strip */}
      <div class="grid grid-cols-7 gap-1 text-center">
        {weekDates.map((d) => {
          const dayNum = parseDateKey(d).getDate();
          const active = d === selectedDate;
          const kcal = kcalByDate.get(d) ?? 0;
          const pct = plan.targetCalories > 0 ? Math.min(1, kcal / plan.targetCalories) : 0;
          return (
            <button
              key={d}
              onClick={() => onSelectDate(d)}
              class={`py-2 rounded-xl flex flex-col items-center gap-1 transition-colors duration-150 ${
                active ? 'bg-[var(--surface-raised)]' : 'hover:bg-[var(--surface)]'
              }`}
            >
              <span class="text-[11px] text-[var(--text-muted)]">{formatWeekdayShort(d)}</span>
              <span
                class={`w-7 h-7 rounded-full flex items-center justify-center text-xs tabular-nums border ${
                  active
                    ? 'border-[var(--accent)] text-[var(--text-primary)] font-medium'
                    : pct > 0.1
                      ? 'border-[var(--accent)]/40 text-[var(--text-secondary)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                }`}
              >
                {dayNum}
              </span>
            </button>
          );
        })}
      </div>

      {/* Macro + Fiber Progress Strip */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3">
        <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {[
            { label: 'kcal', val: Math.round(totals.kcal), target: dayTargets.targetCalories, color: 'bg-[var(--accent)]', span: 'col-span-2' },
            { label: 'P', val: Math.round(totals.protein), target: dayTargets.targetProtein, color: 'bg-[var(--macro-protein)]', span: 'col-span-1' },
            { label: 'F', val: Math.round(totals.fat), target: dayTargets.targetFat, color: 'bg-[var(--macro-fat)]', span: 'col-span-1' },
            { label: 'C', val: Math.round(totals.carbs), target: dayTargets.targetCarbs, color: 'bg-[var(--macro-carbs)]', span: 'col-span-1' },
            { label: 'Fib', val: Math.round(totals.fiber), target: fiberTarget, color: 'bg-[var(--macro-fiber)]', span: 'col-span-1' }
          ].map((m) => {
            const w = m.target > 0 ? Math.min(100, (m.val / m.target) * 100) : 0;
            return (
              <div key={m.label} class={`${m.span} min-w-0`}>
                <div class="text-[11px] tabular-nums break-words">
                  <span class="text-[var(--text-secondary)]">{m.label} </span>
                  <span class="font-medium text-[var(--text-primary)]">{m.val}</span>
                  <span class="text-[var(--text-muted)]">/{m.target}</span>
                </div>
                <div class="h-1 bg-[var(--surface-raised)] rounded-full mt-1.5 overflow-hidden">
                  <div class={`h-full ${m.color}`} style={{ width: `${w}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Water, Workout/Rest Cycling, Fasting Timer */}
        {(() => {
          const waterGoalMl = settings.waterGoalMl ?? 2500;
          const waterPct = Math.min(100, (waterMl / Math.max(500, waterGoalMl)) * 100);
          return (
            <div class="space-y-2 pt-3 border-t border-[var(--border)]">
              <div class="flex items-center justify-between gap-2 flex-wrap text-xs">
                <div class="flex items-center gap-1.5">
                  <span class="text-[var(--text-secondary)] font-medium tabular-nums flex items-center gap-1">
                    <IconDroplet size={14} class="text-[var(--accent-text)]" />
                    {(waterMl / 1000).toFixed(2)} / {(waterGoalMl / 1000).toFixed(1)} L
                  </span>
                  <button
                    onClick={() => onUpdateDayMeta(selectedDate, { waterMl: waterMl + 250 })}
                    class="px-3 min-h-[36px] rounded-lg bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium transition-colors duration-150"
                  >
                    +250ml
                  </button>
                  <button
                    onClick={() => onUpdateDayMeta(selectedDate, { waterMl: waterMl + 500 })}
                    class="px-3 min-h-[36px] rounded-lg bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium transition-colors duration-150"
                  >
                    +500ml
                  </button>
                </div>

                <div class="flex items-center gap-2">
            {plan.carbCycling && (
              <button
                onClick={() =>
                  onUpdateDayMeta(selectedDate, {
                    dayType: dayType === 'workout' ? 'rest' : 'workout'
                  })
                }
                class={`px-3 min-h-[36px] rounded-lg text-[11px] font-medium flex items-center gap-1.5 border transition-colors duration-150 ${
                  dayType === 'workout'
                    ? 'bg-[var(--accent)]/15 text-[var(--accent-text)] border-[var(--accent)]/40'
                    : 'bg-[var(--surface-raised)] border-transparent text-[var(--text-secondary)]'
                }`}
              >
                <IconDumbbell size={13} />
                <span>{dayType === 'workout' ? 'Workout day' : 'Rest day'}</span>
              </button>
            )}
            {(settings.showFastingTimer ?? true) && (
              <div class="flex items-center gap-1">
                <button
                  onClick={onToggleFast}
                  class={`px-3 min-h-[36px] rounded-lg text-[11px] font-medium tabular-nums flex items-center gap-1.5 border transition-colors duration-150 ${
                    fastingStart
                      ? 'bg-[var(--accent)]/15 text-[var(--accent-text)] border-[var(--accent)]/40'
                      : 'bg-[var(--surface-raised)] border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  <IconTimer size={13} />
                  <span>{fastingStart ? `${elapsedHrs.toFixed(1)}/${fastingGoalHrs}h` : 'Start fast'}</span>
                </button>
                <select
                  aria-label="Fasting goal hours"
                  value={fastingGoalHrs}
                  onChange={(e) => onSetFastingGoal(Number((e.target as HTMLSelectElement).value))}
                  class="h-9 px-2 rounded-lg bg-[var(--surface-raised)] text-[11px] text-[var(--text-secondary)] tabular-nums border border-transparent focus:border-[var(--border-strong)]"
                >
                  {[14, 16, 18, 20].map((h) => (
                    <option key={h} value={h}>
                      {h}h
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
              </div>
              <div class="h-1 bg-[var(--surface-raised)] rounded-full overflow-hidden">
                <div class="h-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${waterPct}%` }} />
              </div>
            </div>
          );
        })()}
      </div>

      {/* Smart Remaining Macros Suggester */}
      {suggestions.length > 0 && (
        <div class="bg-[var(--surface)] rounded-2xl border border-[var(--border)] px-4 py-3">
          <button
            onClick={() => setShowSuggestions(!showSuggestions)}
            class="w-full flex items-center justify-between text-xs"
          >
            <span class="text-[var(--text-primary)] font-medium tabular-nums">
              Remaining suggestions ({Math.max(0, Math.round(dayTargets.targetCalories - totals.kcal))} kcal &{' '}
              {Math.max(0, Math.round(dayTargets.targetProtein - totals.protein))}g protein left)
            </span>
            <span class="text-[var(--text-muted)]">
              {showSuggestions ? <IconChevronDown size={15} /> : <IconChevronRight size={15} />}
            </span>
          </button>
          {showSuggestions && (
            <div class="mt-3 pt-3 border-t border-[var(--border)] space-y-2">
              {suggestions.map((s) => (
                <div key={s.food.id} class="flex items-center justify-between text-xs gap-3">
                  <div class="min-w-0">
                    <div class="text-[var(--text-primary)] truncate">
                      {s.grams}g {s.food.name}
                    </div>
                    <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {s.macros.kcal} kcal · {s.macros.protein}P {s.macros.fat}F {s.macros.carbs}C
                    </div>
                  </div>
                  <button
                    onClick={() => onLogSuggestion(s.food, s.grams, new Date().getHours())}
                    class="px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] font-medium shrink-0 transition-opacity duration-150 hover:opacity-90"
                  >
                    Log @ {formatHour(new Date().getHours())}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Day Status + Copy Day */}
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-1 bg-[var(--surface)] p-1 rounded-xl border border-[var(--border)]">
          {(
            [
              ['normal', 'Logged normally'],
              ['partial', 'Partially logged'],
              ['fasted', 'Fasted']
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              onClick={() => onSetDayStatus(selectedDate, val)}
              class={`px-3 min-h-[36px] rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                currentStatus === val
                  ? 'bg-[var(--accent)] border border-[var(--border-strong)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            const yesterday = addDays(selectedDate, -1);
            if (!logs.some((l) => l.date === yesterday)) {
              setSavedToast('Nothing logged yesterday to copy');
              window.setTimeout(() => setSavedToast(null), 2500);
              return;
            }
            onCopyDay(yesterday, selectedDate);
            setSavedToast('Copied yesterday’s meals');
            window.setTimeout(() => setSavedToast(null), 2500);
          }}
          class="px-3 min-h-[40px] rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors duration-150"
          title="Copy all logs from previous day"
        >
          <IconCopy size={13} />
          <span>Copy yesterday</span>
        </button>
      </div>

      {dayLogs.length === 0 && (
        <div class="card-surface rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div class="text-sm font-medium text-[var(--text-primary)]">Nothing logged yet</div>
            <div class="text-xs text-[var(--text-secondary)] mt-0.5">
              Tap Log food or Copy yesterday to fill this day.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenQuickLog(currentHour)}
            class="min-h-[40px] px-3.5 rounded-[10px] bg-[var(--accent)] border border-[var(--border-strong)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
          >
            Log food
          </button>
        </div>
      )}

      {savedToast && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3 py-2">
          {savedToast}
        </div>
      )}

      {undoDelete && (
        <div class="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[min(340px,calc(100%-2rem))] bg-[var(--surface-raised)] border border-[var(--border-strong)] shadow-[var(--shadow-card)] text-xs rounded-2xl px-4 py-3 flex items-center justify-between gap-3 animate-[toastIn_180ms_var(--ease-out)]">
          <span class="text-[var(--text-primary)] truncate">Removed {undoDelete.label}</span>
          <button
            onClick={() => {
              onRestoreLogs(undoDelete.items);
              setUndoDelete(null);
            }}
            class="text-[var(--accent-text)] font-semibold shrink-0 hover:underline"
          >
            Undo
          </button>
        </div>
      )}

      {/* Hourly Timeline */}
      <div class="space-y-2">
        {(dayLogs.length > 0 || showAllHours) && visibleHours.map((hour) => {
          const hourLogs = dayLogs.filter((l) => l.hour === hour);
          const yesterdayDate = addDays(selectedDate, -1);
          const hasYesterdayHour = logs.some((l) => l.date === yesterdayDate && l.hour === hour);
          const grouped = new Map<string, LogEntry[]>();
          const singles: LogEntry[] = [];

          for (const item of hourLogs) {
            if (item.groupId) {
              const list = grouped.get(item.groupId) ?? [];
              list.push(item);
              grouped.set(item.groupId, list);
            } else {
              singles.push(item);
            }
          }

          return (
            <div key={hour} class="flex items-start gap-3 pt-2 border-t border-[var(--border)]/60 first:border-t-0 first:pt-0">
              <div class="w-12 pt-2 text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                {formatHour(hour)}
              </div>

              <div class="flex-1 min-w-0 space-y-2">
                <div class="flex items-center justify-between gap-2 pt-1">
                  <div class="flex items-center gap-2">
                    <button
                      onClick={() => onOpenQuickLog(hour)}
                      class="w-10 h-10 md:w-8 md:h-8 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--accent-text)] hover:border-[var(--accent)]/50 flex items-center justify-center transition-colors duration-150"
                      aria-label={`Add food at ${formatHour(hour)}`}
                    >
                      <IconPlus size={15} />
                    </button>
                    {singles.length >= 2 && (
                      <button
                        onClick={() => {
                          const name = `${formatHour(hour)} Meal`;
                          onSaveRecipe(name, singles);
                          setSavedToast(`Saved "${name}" to Combos & Library`);
                          setTimeout(() => setSavedToast(null), 2500);
                        }}
                        class="min-h-[36px] px-2 text-[11px] text-[var(--accent-text)] font-medium hover:underline"
                      >
                        Save combo
                      </button>
                    )}
                  </div>
                  {hourLogs.length > 0 ? (
                    <span class="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {Math.round(hourLogs.reduce((s, x) => s + x.kcal, 0))} kcal ·{' '}
                      {Math.round(hourLogs.reduce((s, x) => s + x.protein, 0))}P{' '}
                      {Math.round(hourLogs.reduce((s, x) => s + x.fat, 0))}F{' '}
                      {Math.round(hourLogs.reduce((s, x) => s + x.carbs, 0))}C
                    </span>
                  ) : hasYesterdayHour ? (
                    <button
                      onClick={() => onCopyHourMeal(yesterdayDate, hour, selectedDate, hour)}
                      class="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-secondary)] flex items-center gap-1 transition-colors duration-150"
                      title="Copy yesterday's meal from this hour"
                    >
                      <IconCopy size={12} />
                      <span>Copy</span>
                    </button>
                  ) : null}
                </div>

                {/* Grouped Combo Meals */}
                {Array.from(grouped.entries()).map(([gid, items]) => {
                  const sumKcal = Math.round(items.reduce((s, x) => s + x.kcal, 0));
                  const sumP = Math.round(items.reduce((s, x) => s + x.protein, 0));
                  const sumF = Math.round(items.reduce((s, x) => s + x.fat, 0));
                  const sumC = Math.round(items.reduce((s, x) => s + x.carbs, 0));
                  const isOpen = !!expandedGroups[gid];
                  return (
                    <div key={gid} class="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-3">
                      <div class="flex items-center justify-between gap-2">
                        <button onClick={() => toggleGroup(gid)} class="text-left flex-1 min-w-0">
                          <div class="text-sm font-medium truncate">
                            {items[0].groupName ?? 'Meal'}
                          </div>
                          <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {items.length} items · {sumP}P {sumF}F {sumC}C
                          </div>
                        </button>
                        <span class="text-sm font-medium tabular-nums">{sumKcal}</span>
                        <button
                          onClick={() => toggleGroup(gid)}
                          class="w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] shrink-0"
                          aria-label={isOpen ? 'Collapse meal' : 'Expand meal'}
                        >
                          {isOpen ? <IconChevronDown size={15} /> : <IconChevronRight size={15} />}
                        </button>
                        {confirmDeleteGroup === gid ? (
                          <button
                            onClick={() => {
                              deleteWithUndo(items[0].groupName ?? 'Meal', items);
                              setConfirmDeleteGroup(null);
                            }}
                            class="min-h-[36px] px-2.5 rounded-lg bg-[var(--danger)] text-white text-[11px] font-medium shrink-0"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setConfirmDeleteGroup(gid);
                              window.setTimeout(() => {
                                setConfirmDeleteGroup((curr) => (curr === gid ? null : curr));
                              }, 3000);
                            }}
                            class="w-10 h-10 -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors duration-150 shrink-0"
                            aria-label="Delete meal"
                          >
                            <IconClose size={14} />
                          </button>
                        )}
                      </div>

                      {isOpen && (
                        <div class="mt-2 pt-2 border-t border-[var(--border)] space-y-2">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              class="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                            >
                              <span class="truncate pr-2">
                                {item.name} ({item.quantity} × {item.unitLabel})
                              </span>
                              <div class="flex items-center gap-1 shrink-0">
                                <span class="tabular-nums text-[var(--text-primary)]">{Math.round(item.kcal)}</span>
                                <button
                                  onClick={() => deleteWithUndo(item.name, [item])}
                                  class="w-10 h-10 -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors duration-150"
                                  aria-label="Delete item"
                                >
                                  <IconClose size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                          <button
                            onClick={() => {
                              const name = items[0].groupName ?? 'Saved Meal';
                              onSaveRecipe(name, items);
                              setSavedToast(`Saved "${name}" to Combos & Library`);
                              setTimeout(() => setSavedToast(null), 2500);
                            }}
                            class="text-[11px] text-[var(--accent-text)] hover:underline pt-1"
                          >
                            Save as recipe
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Single Items (Tap to adjust quantity) */}
                {singles.map((item) => {
                  const isEditing = editingId === item.id;
                  const scaleQty = (nextQty: number) => {
                    if (nextQty <= 0 || item.quantity <= 0) return;
                    const ratio = nextQty / item.quantity;
                    onUpdateLog({
                      ...item,
                      quantity: nextQty,
                      kcal: Math.round(item.kcal * ratio),
                      protein: Math.round(item.protein * ratio * 10) / 10,
                      fat: Math.round(item.fat * ratio * 10) / 10,
                      carbs: Math.round(item.carbs * ratio * 10) / 10
                    });
                  };
                  return (
                    <div
                      key={item.id}
                      class="bg-[var(--surface)] rounded-xl border border-[var(--border)] px-3 py-2.5 space-y-2"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <button
                          onClick={() => setEditingId(isEditing ? null : item.id)}
                          class="min-w-0 text-left flex-1"
                        >
                          <div class="text-sm font-medium truncate">
                            {item.name}
                            {item.prepStyle !== 'standard' && (
                              <span class="ml-2 text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                                {item.prepStyle === 'home' ? 'Light oil' : 'Hotel/Ghee'}
                              </span>
                            )}
                          </div>
                          <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {item.quantity} × {item.unitLabel} · {Math.round(item.protein)}P{' '}
                            {Math.round(item.fat)}F {Math.round(item.carbs)}C
                          </div>
                        </button>
                        <div class="flex items-center gap-1 shrink-0">
                          <span class="text-sm font-medium tabular-nums">
                            {Math.round(item.kcal)}
                          </span>
                          <button
                            onClick={() => deleteWithUndo(item.name, [item])}
                            class="w-11 h-11 -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors duration-150"
                            aria-label="Delete item"
                          >
                            <IconClose size={14} />
                          </button>
                        </div>
                      </div>
                      {isEditing && (
                        <div class="space-y-2 pt-2 border-t border-[var(--border)] text-xs">
                          <div class="flex items-center justify-between">
                            <span class="text-[var(--text-secondary)]">Quantity</span>
                            <div class="flex items-center gap-1.5">
                              {[0.5, 1, 1.5, 2, 3].map((q) => (
                                <button
                                  key={q}
                                  onClick={() => scaleQty(q)}
                                  class={`px-2 py-1 rounded-lg tabular-nums ${
                                    item.quantity === q
                                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                                      : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {q}×
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => scaleQty(Math.round((item.quantity + 1) * 10) / 10)}
                                class="px-2 py-1 rounded-lg tabular-nums bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-primary)] font-medium"
                              >
                                +1
                              </button>
                            </div>
                          </div>
                          <div class="flex items-center justify-between">
                            <span class="text-[var(--text-secondary)]">Move to hour</span>
                            <select
                              aria-label="Move item to hour"
                              value={item.hour}
                              onChange={(e) =>
                                onUpdateLog({
                                  ...item,
                                  hour: Number((e.target as HTMLSelectElement).value)
                                })
                              }
                              class="h-8 px-2 rounded-lg bg-[var(--surface-raised)] text-xs text-[var(--text-primary)] border border-[var(--border)]"
                            >
                              {Array.from({ length: 24 }, (_, h) => (
                                <option key={h} value={h}>
                                  {formatHour(h)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div class="pt-2 flex justify-center">
          <button
            onClick={() => setShowAllHours((v) => !v)}
            class="px-4 min-h-[40px] rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
          >
            {showAllHours ? 'Compact empty hours' : 'Show all 24 hours'}
          </button>
        </div>
      </div>
    </div>
  );
}
