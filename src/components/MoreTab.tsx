import { useEffect, useState } from 'preact/hooks';
import type {
  AccentColor,
  AppSettings,
  FoodItem,
  GoalType,
  PlanConfig,
  WeightEntry
} from '../types';
import { db, requestPersistentStorage } from '../db/storage';
import { decryptBackupJson, encryptBackupJson, type EncryptedBackupEnvelope } from '../db/crypto';
import { computeMacroTargets } from '../engine/analytics';
import { toDateKey } from '../engine/date';
import { parseNutritionText } from '../engine/nutritionParser';
import { IconClose } from './Icons';
import { Switch } from './Switch';

interface Props {
  weights: WeightEntry[];
  customFoods: FoodItem[];
  plan: PlanConfig;
  settings: AppSettings;
  onSaveWeight: (entry: WeightEntry) => void;
  onAddCustomFood: (food: FoodItem) => void;
  onDeleteCustomFood: (id: string) => void;
  onUpdatePlan: (next: PlanConfig) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onNavigateTab: (tab: 'dashboard' | 'log' | 'plan' | 'more') => void;
  onReloadAll: () => void;
}

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: 'amber', label: 'Amber', swatch: '#D98B3A' },
  { id: 'sage', label: 'Sage', swatch: '#4E9F76' },
  { id: 'copper', label: 'Copper', swatch: '#C86D4B' },
  { id: 'slate', label: 'Slate', swatch: '#6894C8' }
];

export function MoreTab({
  weights,
  customFoods,
  plan,
  settings,
  onSaveWeight,
  onAddCustomFood,
  onDeleteCustomFood,
  onUpdatePlan,
  onUpdateSettings,
  onNavigateTab,
  onReloadAll
}: Props) {
  const [weightDate, setWeightDate] = useState(toDateKey());
  const [weightVal, setWeightVal] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [storageUsage, setStorageUsage] = useState<string | null>(null);

  // Starting state & goal drafts
  const [startWeightInput, setStartWeightInput] = useState(
    settings.startWeightKg ? String(settings.startWeightKg) : ''
  );
  const [startDateInput, setStartDateInput] = useState(settings.startDate ?? toDateKey());
  const [goalWeightInput, setGoalWeightInput] = useState(String(plan.goalWeightKg));

  useEffect(() => {
    setStartWeightInput(settings.startWeightKg ? String(settings.startWeightKg) : '');
  }, [settings.startWeightKg]);

  useEffect(() => {
    if (settings.startDate) setStartDateInput(settings.startDate);
  }, [settings.startDate]);

  useEffect(() => {
    setGoalWeightInput(String(plan.goalWeightKg));
  }, [plan.goalWeightKg]);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then(({ usage, quota }) => {
          if (typeof usage === 'number') {
            const usedKb = Math.max(1, Math.round(usage / 1024));
            const quotaMb = quota ? Math.round(quota / (1024 * 1024)) : null;
            setStorageUsage(quotaMb ? `${usedKb} KB of ${quotaMb} MB` : `${usedKb} KB`);
          }
        })
        .catch(() => {});
    }
  }, []);

  // Custom food form
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [cfWords, setCfWords] = useState('');
  const [cfName, setCfName] = useState('');
  const [cfNameManual, setCfNameManual] = useState(false);
  const [cfUnit, setCfUnit] = useState('1 serving');
  const [cfGramsPerUnit, setCfGramsPerUnit] = useState('100');
  const [cfKcal, setCfKcal] = useState('');
  const [cfP, setCfP] = useState('');
  const [cfF, setCfF] = useState('');
  const [cfC, setCfC] = useState('');
  const [confirmDeleteFoodId, setConfirmDeleteFoodId] = useState<string | null>(null);

  const handleWeightSubmit = (e: Event) => {
    e.preventDefault();
    const w = Number(weightVal);
    if (!(w > 20 && w < 300)) {
      setStatusMsg('Enter a weight between 20 and 300 kg');
      return;
    }
    onSaveWeight({ date: weightDate, weightKg: Math.round(w * 100) / 100 });
    setWeightVal('');
    setStatusMsg(`Saved ${w} kg for ${weightDate}`);
  };

  const handleCfWordsInput = (val: string) => {
    setCfWords(val);
    const parsed = parseNutritionText(val);
    if (parsed.kcal !== undefined) setCfKcal(String(parsed.kcal));
    if (parsed.protein !== undefined) setCfP(String(parsed.protein));
    if (parsed.fat !== undefined) setCfF(String(parsed.fat));
    if (parsed.carbs !== undefined) setCfC(String(parsed.carbs));
    if (parsed.name && !cfNameManual) setCfName(parsed.name);
    if (parsed.gramsPerUnit !== undefined) setCfGramsPerUnit(String(parsed.gramsPerUnit));
    if (parsed.unitLabel) setCfUnit(parsed.unitLabel);
  };

  const resetCustomFoodForm = () => {
    setEditingFoodId(null);
    setCfWords('');
    setCfName('');
    setCfNameManual(false);
    setCfUnit('1 serving');
    setCfGramsPerUnit('100');
    setCfKcal('');
    setCfP('');
    setCfF('');
    setCfC('');
  };

  const handleCustomFoodSubmit = (e: Event) => {
    e.preventDefault();
    if (!cfName.trim()) return;
    const protein = Number(cfP) || 0;
    const fat = Number(cfF) || 0;
    const carbs = Number(cfC) || 0;
    const kcal = Number(cfKcal) || Math.round(protein * 4 + carbs * 4 + fat * 9);
    const gramsPerUnit = Math.max(1, Number(cfGramsPerUnit) || 100);
    onAddCustomFood({
      id: editingFoodId ?? `custom_${Date.now()}`,
      name: cfName.trim(),
      category: 'pan_indian',
      unitLabel: cfUnit.trim() || '1 serving',
      gramsPerUnit,
      kcal,
      protein,
      fat,
      carbs,
      isCustom: true
    });
    setStatusMsg(editingFoodId ? 'Updated custom food' : 'Added custom food to offline library');
    resetCustomFoodForm();
  };

  const startEditCustomFood = (food: FoodItem) => {
    setEditingFoodId(food.id);
    setCfWords('');
    setCfName(food.name);
    setCfNameManual(true);
    setCfUnit(food.unitLabel);
    setCfGramsPerUnit(String(food.gramsPerUnit || 100));
    setCfKcal(String(food.kcal));
    setCfP(String(food.protein));
    setCfF(String(food.fat));
    setCfC(String(food.carbs));
  };

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    const payload = await db.exportBackup();
    const json = JSON.stringify(payload, null, 2);
    const out = passphrase.trim()
      ? JSON.stringify(await encryptBackupJson(json, passphrase.trim()), null, 2)
      : json;
    const filename = `openmycaltracker-backup-${toDateKey()}${passphrase.trim() ? '.enc' : ''}.json`;
    downloadTextFile(out, filename, 'application/json');

    await db.putSettings({ ...settings, lastBackupAt: Date.now() });
    onReloadAll();
    setStatusMsg(passphrase.trim() ? 'Exported AES-GCM encrypted backup' : 'Exported JSON backup');
  };

  const handleExportCsv = async () => {
    const logs = await db.getAllLogs();
    const esc = (v: string | number) => {
      const s = String(v);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = 'date,hour,name,quantity,unit,prep_style,kcal,protein_g,fat_g,carbs_g,fiber_g';
    const rows = logs
      .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)
      .map((l) =>
        [
          l.date,
          l.hour,
          esc(l.name),
          l.quantity,
          esc(l.unitLabel),
          l.prepStyle,
          l.kcal,
          l.protein,
          l.fat,
          l.carbs,
          l.fiber ?? 0
        ].join(',')
      );
    downloadTextFile(
      [header, ...rows].join('\n'),
      `openmycaltracker-logs-${toDateKey()}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMsg(`Exported ${logs.length} log entries as CSV`);
  };

  const handleImport = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      let plainJson = text;
      if (parsed.encrypted) {
        if (!passphrase.trim()) {
          setStatusMsg('Enter your backup passphrase above before importing');
          return;
        }
        plainJson = await decryptBackupJson(parsed as EncryptedBackupEnvelope, passphrase.trim());
      }
      await db.importBackup(JSON.parse(plainJson));
      onReloadAll();
      setStatusMsg('Backup restored');
    } catch {
      setStatusMsg('Import failed: invalid file or wrong passphrase');
    } finally {
      input.value = '';
    }
  };

  const handleRequestPersistence = async () => {
    const persisted = await requestPersistentStorage();
    onUpdateSettings({ storagePersisted: persisted });
    setStatusMsg(
      persisted
        ? 'Persistent storage enabled on this device'
        : 'Browser kept standard storage (install as PWA to persist)'
    );
  };

  const saveStartingState = (e: Event) => {
    e.preventDefault();
    const sw = Number(startWeightInput);
    const gw = Number(goalWeightInput);
    if (startWeightInput !== '' && !(sw > 25 && sw < 300)) {
      setStatusMsg('Enter a starting weight between 25 and 300 kg');
      return;
    }
    if (!(gw >= 35 && gw <= 300)) {
      setStatusMsg('Enter a goal weight between 35 and 300 kg');
      return;
    }
    onUpdateSettings({
      startWeightKg: startWeightInput !== '' ? Math.round(sw * 10) / 10 : undefined,
      startDate: startDateInput
    });
    if (gw !== plan.goalWeightKg) {
      const targets = computeMacroTargets(plan.estimatedExpenditure, { ...plan, goalWeightKg: gw }, gw, false);
      onUpdatePlan({ ...plan, goalWeightKg: gw, ...targets });
    }
    setStatusMsg('Saved starting state and goals');
  };

  const updateGoalDirection = (goalType: GoalType) => {
    const rateKgPerWeek = goalType === 'lose' ? -0.35 : goalType === 'gain' ? 0.25 : 0;
    const nextPlan: PlanConfig = { ...plan, goalType, rateKgPerWeek };
    const targets = computeMacroTargets(
      nextPlan.estimatedExpenditure,
      nextPlan,
      nextPlan.goalWeightKg,
      false
    );
    onUpdatePlan({ ...nextPlan, ...targets });
  };

  const sortedWeights = [...weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const latestWeight = sortedWeights[0]?.weightKg ?? null;
  const startDelta =
    settings.startWeightKg && latestWeight !== null
      ? Math.round((latestWeight - settings.startWeightKg) * 10) / 10
      : null;

  const themeMode = settings.themeMode ?? 'dark';
  const accentColor = settings.accentColor ?? 'amber';
  const desktopWidth = settings.desktopWidth ?? 'wide';
  const layoutDensity = settings.layoutDensity ?? 'comfortable';
  const showWeeklyChart = settings.showWeeklyChart ?? true;
  const showFastingTimer = settings.showFastingTimer ?? true;

  return (
    <div class="space-y-5">
      <h1 class="text-2xl font-semibold tracking-tight">Settings & more</h1>

      {statusMsg && (
        <div
          role="status"
          class="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] text-center px-4 py-2 rounded-full bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs font-medium shadow-lg animate-[toastIn_180ms_var(--ease-out)]"
        >
          {statusMsg}
        </div>
      )}

      {/* Appearance & Layout */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-4">
        <div class="text-sm font-medium">Appearance and layout</div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <div class="text-xs text-[var(--text-secondary)] mb-1.5">Theme</div>
            <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => onUpdateSettings({ themeMode: mode })}
                  class={`min-h-[38px] rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                    themeMode === mode
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div class="text-xs text-[var(--text-secondary)] mb-1.5">Density</div>
            <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
              {(['comfortable', 'compact'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => onUpdateSettings({ layoutDensity: d })}
                  class={`min-h-[38px] rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                    layoutDensity === d
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {d === 'comfortable' ? 'Roomy' : 'Compact'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Accent color</div>
          <div class="grid grid-cols-4 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onUpdateSettings({ accentColor: opt.id })}
                class={`min-h-[38px] rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                  accentColor === opt.id
                    ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <span
                  class="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: opt.swatch }}
                />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div class="hidden md:block">
          <div class="text-xs text-[var(--text-secondary)] mb-1.5">Desktop width</div>
          <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
            {(
              [
                ['focused', 'Focused (mobile width)'],
                ['wide', 'Wide (desktop)']
              ] as const
            ).map(([w, label]) => (
              <button
                key={w}
                onClick={() => onUpdateSettings({ desktopWidth: w })}
                class={`min-h-[38px] rounded-lg text-xs font-medium transition-colors duration-150 ${
                  desktopWidth === w
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div class="pt-1 border-t border-[var(--border)]">
          <Switch
            checked={showWeeklyChart}
            onChange={(checked) => onUpdateSettings({ showWeeklyChart: checked })}
            label="Show weekly chart on Dashboard"
          />
          <Switch
            checked={showFastingTimer}
            onChange={(checked) => onUpdateSettings({ showFastingTimer: checked })}
            label="Show fasting timer in Log"
          />
        </div>
      </div>

      {/* Starting State, Goals & Plan */}
      <form
        onSubmit={saveStartingState}
        class="card-surface rounded-2xl p-4 space-y-3"
      >
        <div class="flex items-center justify-between">
          <div class="text-sm font-medium">Starting state and goals</div>
          <button
            type="button"
            onClick={() => onNavigateTab('plan')}
            class="min-h-[36px] px-2 -mr-2 text-xs text-[var(--accent)] font-medium hover:underline"
          >
            Edit full plan
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Start weight (kg)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder="e.g. 75"
              value={startWeightInput}
              onInput={(e) => setStartWeightInput((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Goal weight (kg)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              value={goalWeightInput}
              onInput={(e) => setGoalWeightInput((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-sm tabular-nums"
            />
          </div>
          <div class="col-span-2 sm:col-span-1">
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Start date</label>
            <input
              type="date"
              value={startDateInput}
              onInput={(e) => setStartDateInput((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs"
            />
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
          {(['lose', 'maintain', 'gain'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => updateGoalDirection(g)}
              class={`min-h-[38px] rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
                plan.goalType === g
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <span class="text-[11px] text-[var(--text-muted)] tabular-nums">
            {startDelta !== null
              ? `Since start: ${startDelta > 0 ? '+' : ''}${startDelta.toFixed(1)} kg · Target ${plan.targetCalories} kcal`
              : `Current target: ${plan.targetCalories} kcal · ${plan.targetProtein}g P`}
          </span>
          <button
            type="submit"
            class="min-h-[44px] md:min-h-[36px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
          >
            Save goals
          </button>
        </div>
      </form>

      {/* Where Data Stores & Privacy */}
      <div class="card-surface rounded-2xl p-4 space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium">Storage and privacy</span>
          {!settings.storagePersisted && (
            <button
              onClick={handleRequestPersistence}
              class="min-h-[36px] px-2 -mr-2 text-[11px] text-[var(--accent)] font-medium hover:underline"
            >
              Protect storage
            </button>
          )}
        </div>
        <div class="space-y-1.5 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Data location</span>
            <span class="text-[var(--text-primary)]">Stored on this device</span>
          </div>
          {storageUsage && (
            <div class="flex items-center justify-between">
              <span class="text-[var(--text-secondary)]">Local usage</span>
              <span class="text-[var(--text-primary)] tabular-nums">{storageUsage}</span>
            </div>
          )}
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Permissions requested</span>
            <span class="text-[var(--text-primary)] tabular-nums">None</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Tracking &amp; external APIs</span>
            <span class="text-[var(--text-primary)]">Protected · Offline ready</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Storage durability</span>
            <span class="text-[var(--text-primary)]">
              {settings.storagePersisted ? 'Protected storage' : 'Standard storage'}
            </span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Last backup</span>
            <span class="text-[var(--text-primary)] tabular-nums">
              {settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString() : 'Never'}
            </span>
          </div>
        </div>
        <p class="text-[11px] text-[var(--text-muted)] pt-1">
          Data stays on this device per browser. On iPhone, a Home Screen app keeps separate data from Safari tabs—export a backup before switching.
        </p>
      </div>

      {/* Backup & Import */}
      <div class="card-surface rounded-2xl p-4 space-y-3">
        <div class="text-sm font-medium">Backup &amp; export (Encrypted or CSV)</div>
        <input
          type="password"
          placeholder="Optional backup passphrase"
          value={passphrase}
          onInput={(e) => setPassphrase((e.target as HTMLInputElement).value)}
          class="w-full h-11 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
        />
        <div class="grid grid-cols-3 gap-2">
          <button
            onClick={handleExport}
            class="h-11 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            Export JSON
          </button>
          <button
            onClick={handleExportCsv}
            class="h-11 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            Export CSV
          </button>
          <label class="h-11 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors duration-150 hover:border-[var(--border-strong)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]">
            Import JSON
            <input type="file" accept=".json,application/json" onChange={handleImport} class="sr-only" />
          </label>
        </div>
        <p class="text-[11px] text-[var(--text-muted)]">
          Recommended: export weekly (or at least monthly). On iPhone/Safari, delete older backup files in the Files app manually.
        </p>
      </div>

      {/* Weight Logger */}
      <form
        onSubmit={handleWeightSubmit}
        class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3"
      >
        <div class="text-sm font-medium">Log scale weight</div>
        <div class="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={weightDate}
            onInput={(e) => setWeightDate((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
          />
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            placeholder="Weight (kg)"
            value={weightVal}
            onInput={(e) => setWeightVal((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
          />
        </div>
        <button
          type="submit"
          class="w-full h-10 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium transition-opacity duration-150 hover:opacity-90"
        >
          Save weigh-in
        </button>

        {sortedWeights.length > 0 && (
          <div class="pt-3 border-t border-[var(--border)] flex flex-wrap gap-2">
            {sortedWeights.map((w) => (
              <span
                key={w.date}
                class="text-[11px] bg-[var(--bg)] border border-[var(--border)] rounded-lg px-2 py-1 tabular-nums text-[var(--text-secondary)]"
              >
                {w.date.slice(5)}: <span class="text-[var(--text-primary)] font-medium">{w.weightKg} kg</span>
              </span>
            ))}
          </div>
        )}
      </form>

      {/* Custom Food Builder */}
      <form
        onSubmit={handleCustomFoodSubmit}
        class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3"
      >
        <div class="text-sm font-medium">Add custom food ({customFoods.length} saved)</div>
        <div>
          <label class="text-xs text-[var(--text-secondary)] block mb-1">
            Quick fill with words <span class="text-[var(--text-muted)]">(auto-separates kcal, P, F, C)</span>
          </label>
          <textarea
            rows={3}
            placeholder="e.g. Chicken breast 100g: 165 calories, 31g protein, 3.6g fat, 0g carbs"
            value={cfWords}
            onInput={(e) => handleCfWordsInput((e.target as HTMLTextAreaElement).value)}
            class="w-full min-h-[72px] no-scrollbar bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 py-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] resize-none"
          />
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="col-span-3 sm:col-span-2">
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Food name</label>
            <input
              type="text"
              placeholder="e.g. Mom's Sambar"
              value={cfName}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setCfName(v);
                setCfNameManual(v.trim().length > 0);
              }}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
            />
          </div>
          <div class="col-span-1">
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Grams / unit</label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              placeholder="100"
              value={cfGramsPerUnit}
              onInput={(e) => setCfGramsPerUnit((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
              title="Grams per unit"
            />
          </div>
          <div class="col-span-2 sm:col-span-3">
            <label class="text-xs text-[var(--text-secondary)] block mb-1">Serving label</label>
            <input
              type="text"
              placeholder="e.g. 1 katori"
              value={cfUnit}
              onInput={(e) => setCfUnit((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
            />
          </div>
        </div>
        <div class="grid grid-cols-4 gap-2">
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">kcal</label>
            <input
              type="number"
              inputMode="numeric"
              placeholder="0"
              value={cfKcal}
              onInput={(e) => setCfKcal((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">P (g)</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={cfP}
              onInput={(e) => setCfP((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">F (g)</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={cfF}
              onInput={(e) => setCfF((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
            />
          </div>
          <div>
            <label class="text-xs text-[var(--text-secondary)] block mb-1">C (g)</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={cfC}
              onInput={(e) => setCfC((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
            />
          </div>
        </div>
        <div class="flex gap-2">
          {editingFoodId && (
            <button
              type="button"
              onClick={resetCustomFoodForm}
              class="px-4 h-10 rounded-[10px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text-secondary)] text-xs font-medium"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={!cfName.trim() || (!cfKcal && !cfP && !cfF && !cfC)}
            class={`flex-1 h-11 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium transition-opacity duration-150 ${
              !cfName.trim() || (!cfKcal && !cfP && !cfF && !cfC)
                ? 'opacity-45 cursor-not-allowed'
                : 'hover:opacity-90'
            }`}
          >
            {editingFoodId ? 'Update custom food' : 'Save to My Foods'}
          </button>
        </div>

        {customFoods.length > 0 && (
          <div class="pt-3 border-t border-[var(--border)] space-y-2">
            {customFoods.map((food) => (
              <div
                key={food.id}
                class="flex items-center justify-between gap-2 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => startEditCustomFood(food)}
                  class="min-w-0 flex-1 text-left min-h-[36px]"
                >
                  <div class="font-medium text-[var(--text-primary)] truncate">{food.name}</div>
                  <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {food.kcal} kcal · {food.unitLabel} ({food.gramsPerUnit}g) · Edit
                  </div>
                </button>
                {confirmDeleteFoodId === food.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCustomFood(food.id);
                      if (editingFoodId === food.id) setEditingFoodId(null);
                      setConfirmDeleteFoodId(null);
                      setStatusMsg(`Removed ${food.name}`);
                    }}
                    class="min-h-[36px] px-2.5 rounded-lg bg-[var(--danger)] text-white text-[11px] font-medium shrink-0"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteFoodId(food.id);
                      window.setTimeout(() => {
                        setConfirmDeleteFoodId((curr) => (curr === food.id ? null : curr));
                      }, 3000);
                    }}
                    class="w-11 h-11 -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors duration-150 shrink-0"
                    aria-label={`Delete ${food.name}`}
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Footer & Rights */}
      <footer class="pt-2 pb-4 text-center text-[11px] text-[var(--text-muted)]">
        © 2026 OpenMyCalTracker · All rights reserved ·{' '}
        <a
          href="https://github.com/onlynaren?tab=repositories"
          target="_blank"
          rel="noopener noreferrer"
          class="text-[var(--text-secondary)] hover:text-[var(--accent)] font-medium transition-colors duration-150"
        >
          @onlynaren
        </a>
      </footer>
    </div>
  );
}
