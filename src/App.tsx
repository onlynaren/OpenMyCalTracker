import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type {
  AppSettings,
  DayMeta,
  DayStatus,
  FoodItem,
  LogEntry,
  PlanConfig,
  SavedRecipe,
  WeightEntry
} from './types';
import indianFoodsJson from './data/indianFoods.json';
import { db, DEFAULT_PLAN, requestPersistentStorage } from './db/storage';
import {
  computeAdaptiveExpenditure,
  computeMacroTargets,
  computeTrendWeights,
  getCycledDayTargets
} from './engine/analytics';
import { scaleMacrosByGrams } from './engine/search';
import { toDateKey } from './engine/date';
import { DashboardTab } from './components/DashboardTab';
import { LogTab } from './components/LogTab';
import { QuickLogModal } from './components/QuickLogModal';
import { PlanTab } from './components/PlanTab';
import { MoreTab } from './components/MoreTab';
import { IconDashboard, IconLog, IconMore, IconPlan, IconPlus } from './components/Icons';

type Tab = 'dashboard' | 'log' | 'plan' | 'more';
const TAB_ORDER: Tab[] = ['dashboard', 'log', 'plan', 'more'];

const BUILTIN_FOODS = indianFoodsJson as FoodItem[];

export function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');
  const [dashboardResetKey, setDashboardResetKey] = useState(0);

  const switchTab = (next: Tab) => {
    if (next === 'dashboard') setDashboardResetKey((k) => k + 1);
    if (next !== tab) {
      setSlideDir(TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(tab) ? 'right' : 'left');
      setTab(next);
    }
  };
  const [selectedDate, setSelectedDate] = useState(toDateKey());
  const [quickLogHour, setQuickLogHour] = useState<number | null>(null);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [dayMeta, setDayMeta] = useState<DayMeta[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [plan, setPlan] = useState<PlanConfig>(DEFAULT_PLAN);
  const [customFoods, setCustomFoods] = useState<FoodItem[]>([]);
  const [recipes, setRecipes] = useState<SavedRecipe[]>([]);
  const [settings, setSettings] = useState<AppSettings>({});
  const [loaded, setLoaded] = useState(false);

  const loadAll = useCallback(async () => {
    const [l, dm, w, p, cf, r, s] = await Promise.all([
      db.getAllLogs(),
      db.getAllDayMeta(),
      db.getAllWeights(),
      db.getPlan(),
      db.getAllCustomFoods(),
      db.getAllRecipes(),
      db.getSettings()
    ]);
    setLogs(l);
    setDayMeta(dm);
    setWeights(w);
    setPlan(p);
    setCustomFoods(cf);
    setRecipes(r);
    setSettings(s);
    setLoaded(true);
  }, []);

  useEffect(() => {
    loadAll();
    requestPersistentStorage().then((persisted) => {
      if (persisted) {
        db.getSettings().then((s) => {
          if (!s.storagePersisted) {
            const next = { ...s, storagePersisted: true };
            db.putSettings(next);
            setSettings(next);
          }
        });
      }
    });
  }, [loadAll]);

  const allFoods = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);

  useEffect(() => {
    const theme = settings.themeMode ?? 'dark';
    const root = document.documentElement;
    let accent = settings.accentColor ?? 'blue';

    if (settings.goalReactiveAccent) {
      const todayKey = toDateKey();
      const todayDayType = dayMeta.find((m) => m.date === todayKey)?.dayType ?? 'rest';
      const todayTargets = getCycledDayTargets(plan, todayDayType);
      let kcal = 0;
      let protein = 0;
      for (const l of logs) {
        if (l.date === todayKey) {
          kcal += l.kcal;
          protein += l.protein;
        }
      }
      if (kcal > todayTargets.targetCalories * 1.05) {
        accent = 'amber';
      } else if (
        kcal >= todayTargets.targetCalories * 0.85 &&
        protein >= todayTargets.targetProtein * 0.85
      ) {
        accent = 'sage';
      } else {
        accent = 'slate';
      }
    }

    root.dataset.theme = theme;
    root.dataset.accent = accent;
    root.dataset.tint = settings.adaptiveSurfaceTint ? 'on' : 'off';
    root.classList.toggle('dark', theme === 'dark');

    const hex = settings.customAccentHex;
    if (accent === 'custom' && hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      root.style.setProperty('--accent', hex);
      root.style.setProperty('--accent-ink', lum > 155 ? '#000000' : '#ffffff');
      if (theme === 'dark' && lum < 95) {
        const mix = (c: number) => Math.round(c + (255 - c) * 0.72);
        root.style.setProperty('--accent-text', `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`);
      } else if (theme === 'light' && lum > 170) {
        const mix = (c: number) => Math.round(c * 0.45);
        root.style.setProperty('--accent-text', `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`);
      } else {
        root.style.removeProperty('--accent-text');
      }
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-ink');
      root.style.removeProperty('--accent-text');
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#F2F2F7' : '#000000');
    }
  }, [
    settings.themeMode,
    settings.accentColor,
    settings.customAccentHex,
    settings.adaptiveSurfaceTint,
    settings.goalReactiveAccent,
    logs,
    dayMeta,
    plan
  ]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    let lastTouchEnd = 0;
    const onGesture = (e: Event) => e.preventDefault();
    const onMultiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      const now = Date.now();
      const target = e.target as HTMLElement | null;
      if (
        now - lastTouchEnd <= 350 &&
        target &&
        !target.closest('button, a, input, select, textarea, label, [role="switch"]')
      ) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '_', '0'].includes(e.key)) {
        e.preventDefault();
      }
    };
    document.addEventListener('gesturestart', onGesture, { passive: false });
    document.addEventListener('gesturechange', onGesture, { passive: false });
    document.addEventListener('gestureend', onGesture, { passive: false });
    document.addEventListener('touchstart', onMultiTouch, { passive: false });
    document.addEventListener('touchmove', onMultiTouch, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: false });
    document.addEventListener('dblclick', onGesture, { passive: false });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('gesturestart', onGesture);
      document.removeEventListener('gesturechange', onGesture);
      document.removeEventListener('gestureend', onGesture);
      document.removeEventListener('touchstart', onMultiTouch);
      document.removeEventListener('touchmove', onMultiTouch);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('dblclick', onGesture);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    await db.putSettings(next);
    setSettings(next);
  };

  const handleLogItems = async (entries: Omit<LogEntry, 'id' | 'createdAt'>[]) => {
    const now = Date.now();
    const created: LogEntry[] = entries.map((e, idx) => ({
      ...e,
      id: `log_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now + idx
    }));
    await Promise.all(created.map((c) => db.putLog(c)));
    setLogs((prev) => [...prev, ...created]);
  };

  const handleUpdateLog = async (updated: LogEntry) => {
    await db.putLog(updated);
    setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  };

  const handleSaveRecipe = async (name: string, items: LogEntry[]) => {
    const recipe: SavedRecipe = {
      id: `rec_${Date.now()}`,
      name,
      items: items.map((i) => ({
        foodId: i.foodId,
        quantity: i.quantity,
        prepStyle: i.prepStyle
      }))
    };
    await db.putRecipe(recipe);
    setRecipes((prev) => [recipe, ...prev]);
  };

  const handleUpdateRecipe = async (recipe: SavedRecipe) => {
    await db.putRecipe(recipe);
    setRecipes((prev) => prev.map((r) => (r.id === recipe.id ? recipe : r)));
  };

  const handleDeleteLog = async (id: string) => {
    await db.deleteLog(id);
    setLogs((prev) => prev.filter((l) => l.id !== id));
  };

  const handleRestoreLogs = async (entries: LogEntry[]) => {
    await Promise.all(entries.map((e) => db.putLog(e)));
    setLogs((prev) => [...prev, ...entries]);
  };

  const handleSetDayStatus = async (date: string, status: DayStatus) => {
    const existing = dayMeta.find((m) => m.date === date);
    const meta: DayMeta = { ...existing, date, status };
    await db.putDayMeta(meta);
    setDayMeta((prev) => [...prev.filter((m) => m.date !== date), meta]);
  };

  const handleUpdateDayMeta = async (date: string, patch: Partial<DayMeta>) => {
    const existing = dayMeta.find((m) => m.date === date) ?? { date, status: 'normal' as const };
    const meta: DayMeta = { ...existing, ...patch, date };
    await db.putDayMeta(meta);
    setDayMeta((prev) => [...prev.filter((m) => m.date !== date), meta]);
  };

  const handleToggleFast = async () => {
    const nextStart = settings.fastingStartAt ? null : Date.now();
    const next = {
      ...settings,
      fastingStartAt: nextStart,
      fastingGoalHours: settings.fastingGoalHours ?? 16
    };
    await db.putSettings(next);
    setSettings(next);
  };

  const handleSetFastingGoal = async (hours: number) => {
    const next = { ...settings, fastingGoalHours: hours };
    await db.putSettings(next);
    setSettings(next);
  };

  const handleLogSuggestion = async (food: FoodItem, grams: number, hour: number) => {
    const m = scaleMacrosByGrams(food, grams, 'standard');
    await handleLogItems([
      {
        date: selectedDate,
        hour,
        foodId: food.id,
        name: food.name,
        unitLabel: `${grams}g`,
        quantity: 1,
        prepStyle: 'standard',
        ...m
      }
    ]);
  };

  const handleCopyDay = async (fromDate: string, toDate: string) => {
    const source = logs.filter((l) => l.date === fromDate);
    if (source.length === 0) return;
    await handleLogItems(
      source.map(({ id: _id, createdAt: _c, ...rest }) => ({ ...rest, date: toDate }))
    );
  };

  const handleCopyHourMeal = async (
    fromDate: string,
    fromHour: number,
    toDate: string,
    toHour: number
  ) => {
    const source = logs.filter((l) => l.date === fromDate && l.hour === fromHour);
    if (source.length === 0) return;
    await handleLogItems(
      source.map(({ id: _id, createdAt: _c, ...rest }) => ({
        ...rest,
        date: toDate,
        hour: toHour
      }))
    );
  };

  const handleSaveWeight = async (entry: WeightEntry) => {
    await db.putWeight(entry);
    setWeights((prev) => [...prev.filter((w) => w.date !== entry.date), entry]);
  };

  const handleAddCustomFood = async (food: FoodItem) => {
    await db.putCustomFood(food);
    setCustomFoods((prev) => [food, ...prev.filter((f) => f.id !== food.id)]);
  };

  const handleDeleteCustomFood = async (id: string) => {
    await db.deleteCustomFood(id);
    setCustomFoods((prev) => prev.filter((f) => f.id !== id));
  };

  const handleDeleteRecipe = async (id: string) => {
    await db.deleteRecipe(id);
    setRecipes((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdatePlan = async (next: PlanConfig) => {
    await db.putPlan(next);
    setPlan(next);
  };

  const handleRunCheckIn = async () => {
    const today = toDateKey();
    const est = computeAdaptiveExpenditure(logs, dayMeta, weights, plan, today);
    const trend = computeTrendWeights(weights);
    const refWeight = trend.length > 0 ? trend[trend.length - 1].trendKg : plan.goalWeightKg;
    const targets = computeMacroTargets(est.kcal, plan, refWeight, true);
    const next: PlanConfig = {
      ...plan,
      ...targets,
      targetProtein: plan.style === 'manual' ? plan.targetProtein : targets.targetProtein,
      estimatedExpenditure: est.kcal,
      expenditureConfidenceRange: est.confidenceRange,
      lastCheckInDate: today
    };
    await handleUpdatePlan(next);
  };

  const handleTogglePinFood = async (foodId: string) => {
    const curr = settings.pinnedFoodIds ?? [];
    const nextIds = curr.includes(foodId) ? curr.filter((id) => id !== foodId) : [foodId, ...curr];
    await handleUpdateSettings({ pinnedFoodIds: nextIds });
  };

  if (!loaded) {
    return (
      <div class="min-h-screen flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Loading local database
      </div>
    );
  }

  const navItems = [
    ['dashboard', 'Dashboard', IconDashboard],
    ['log', 'Log', IconLog],
    ['plan', 'Plan', IconPlan],
    ['more', 'More', IconMore]
  ] as const;

  const widthClass =
    (settings.desktopWidth ?? 'wide') === 'focused' ? 'max-w-md' : 'max-w-md md:max-w-4xl';
  const densityClass =
    (settings.layoutDensity ?? 'comfortable') === 'compact' ? 'text-[13px]' : '';

  return (
    <div class={`min-h-screen bg-[var(--bg)] text-[var(--text-primary)] ${densityClass}`}>
      {/* Desktop Top Navigation */}
      <header class="hidden md:block sticky top-0 z-30 bg-[var(--bg)]/95 backdrop-blur border-b border-[var(--border)]">
        <div class={`${widthClass} mx-auto px-6 h-14 flex items-center justify-between gap-4`}>
          <div class="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" class="w-6 h-6 rounded-md" />
            <span class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              OpenMyCalTracker
            </span>
          </div>
          <nav class="flex items-center gap-1">
            {navItems.map(([id, label, Icon]) => (
              <button
                key={id}
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => {
                  if (id === 'dashboard') setDashboardResetKey((k) => k + 1);
                  setTab(id);
                }}
                class={`h-10 px-3.5 rounded-[10px] text-xs font-medium flex items-center gap-2 transition-colors duration-150 ${
                  tab === id
                    ? 'bg-[var(--surface-raised)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <button
            onClick={() => setQuickLogHour(new Date().getHours())}
            class="h-10 px-3.5 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium flex items-center gap-1.5 transition-opacity duration-150 hover:opacity-90 active:scale-[0.98]"
          >
            <IconPlus size={15} />
            <span>Log food</span>
          </button>
        </div>
      </header>

      <main class={`${widthClass} mx-auto px-4 md:px-6 pt-[calc(1rem+env(safe-area-inset-top))] md:pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-12 overflow-x-hidden`}>
        <div
          key={tab}
          class={
            slideDir === 'right'
              ? 'animate-[tabSlideFromRight_240ms_var(--ease-out)]'
              : 'animate-[tabSlideFromLeft_240ms_var(--ease-out)]'
          }
        >
        {tab === 'dashboard' && (
          <DashboardTab
            logs={logs}
            dayMeta={dayMeta}
            weights={weights}
            plan={plan}
            settings={settings}
            onSaveWeight={handleSaveWeight}
            onRunCheckIn={handleRunCheckIn}
            onNavigateTab={switchTab}
            onOpenQuickLog={() => setQuickLogHour(new Date().getHours())}
            resetKey={dashboardResetKey}
          />
        )}
        {tab === 'log' && (
          <LogTab
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            logs={logs}
            dayMeta={dayMeta}
            plan={plan}
            allFoods={allFoods}
            settings={settings}
            onUpdateLog={handleUpdateLog}
            onDeleteLog={handleDeleteLog}
            onRestoreLogs={handleRestoreLogs}
            onSaveRecipe={handleSaveRecipe}
            onSetDayStatus={handleSetDayStatus}
            onUpdateDayMeta={handleUpdateDayMeta}
            onToggleFast={handleToggleFast}
            onSetFastingGoal={handleSetFastingGoal}
            onLogSuggestion={handleLogSuggestion}
            onCopyDay={handleCopyDay}
            onCopyHourMeal={handleCopyHourMeal}
            onOpenQuickLog={(h) => setQuickLogHour(h)}
          />
        )}
        {tab === 'plan' && (
          <PlanTab
            plan={plan}
            weights={weights}
            onUpdatePlan={handleUpdatePlan}
            onSaveWeight={handleSaveWeight}
            onRunCheckIn={handleRunCheckIn}
          />
        )}
        {tab === 'more' && (
          <MoreTab
            weights={weights}
            customFoods={customFoods}
            plan={plan}
            settings={settings}
            onSaveWeight={handleSaveWeight}
            onAddCustomFood={handleAddCustomFood}
            onDeleteCustomFood={handleDeleteCustomFood}
            onUpdatePlan={handleUpdatePlan}
            onUpdateSettings={handleUpdateSettings}
            onNavigateTab={switchTab}
            onReloadAll={loadAll}
          />
        )}
        </div>
      </main>

      {/* Mobile Floating Pill Navigation Bar with Sliding Indicator */}
      <nav class="md:hidden fixed bottom-[max(0.5rem,calc(env(safe-area-inset-bottom)*0.65))] inset-x-4 z-40 pointer-events-none">
        <div class="max-w-[340px] mx-auto px-2.5 h-14 rounded-full bg-[var(--surface)]/85 backdrop-blur-xl border border-[var(--border-strong)] shadow-[var(--shadow-card)] grid grid-cols-5 items-center relative pointer-events-auto">
          {/* Sliding active pill */}
          <div
            aria-hidden="true"
            class="absolute left-2.5 w-[calc((100%-20px)/5)] flex items-center justify-center pointer-events-none transition-transform duration-300 ease-[var(--ease-out)]"
            style={{
              transform: `translateX(${
                tab === 'dashboard' ? 0 : tab === 'log' ? 100 : tab === 'plan' ? 300 : 400
              }%)`
            }}
          >
            <span class="w-11 h-11 rounded-full bg-[var(--surface-raised)] border border-[var(--border-strong)]" />
          </div>

          {(
            [
              ['dashboard', 'Dashboard', IconDashboard],
              ['log', 'Log', IconLog]
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              aria-current={tab === id ? 'page' : undefined}
              aria-label={label}
              onClick={() => switchTab(id)}
              class={`relative z-10 h-11 flex items-center justify-center rounded-full transition-colors duration-200 ${
                tab === id
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon size={19} />
            </button>
          ))}

          <div class="relative z-10 flex items-center justify-center">
            <button
              onClick={() => setQuickLogHour(new Date().getHours())}
              class="w-11 h-11 rounded-full bg-[var(--warm-pill)] text-[var(--warm-pill-ink)] shadow-sm flex items-center justify-center transition-transform duration-150 active:scale-[0.94]"
              aria-label="Log food"
            >
              <IconPlus size={20} />
            </button>
          </div>

          {(
            [
              ['plan', 'Plan', IconPlan],
              ['more', 'More', IconMore]
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              aria-current={tab === id ? 'page' : undefined}
              aria-label={label}
              onClick={() => switchTab(id)}
              class={`relative z-10 h-11 flex items-center justify-center rounded-full transition-colors duration-200 ${
                tab === id
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon size={19} />
            </button>
          ))}
        </div>
      </nav>

      <QuickLogModal
        isOpen={quickLogHour !== null}
        onClose={() => setQuickLogHour(null)}
        allFoods={allFoods}
        logs={logs}
        recipes={recipes}
        selectedDate={selectedDate}
        initialHour={quickLogHour ?? new Date().getHours()}
        pinnedFoodIds={settings.pinnedFoodIds ?? []}
        onTogglePinFood={handleTogglePinFood}
        onLogItems={handleLogItems}
        onAddCustomFood={handleAddCustomFood}
        onDeleteRecipe={handleDeleteRecipe}
        onUpdateRecipe={handleUpdateRecipe}
      />
    </div>
  );
}
