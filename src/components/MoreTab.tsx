import { useEffect, useState } from 'preact/hooks';
import type {
  AccentColor,
  AppSettings,
  FoodItem,
  PlanConfig,
  WeightEntry
} from '../types';
import { db, requestPersistentStorage } from '../db/storage';
import { decryptBackupJson, encryptBackupJson, type EncryptedBackupEnvelope } from '../db/crypto';
import { computeMacroTargets } from '../engine/analytics';
import { toDateKey } from '../engine/date';
import { IconClose } from './Icons';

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
  { id: 'blue', label: 'Steel', swatch: '#5C8EC4' },
  { id: 'green', label: 'Sage', swatch: '#6BA37C' },
  { id: 'orange', label: 'Sand', swatch: '#C8A26A' },
  { id: 'indigo', label: 'Dusk', swatch: '#8B87C8' },
  { id: 'teal', label: 'Teal', swatch: '#5AA39E' },
  { id: 'pink', label: 'Rose', swatch: '#BD7789' },
  { id: 'purple', label: 'Plum', swatch: '#A183C4' },
  { id: 'mint', label: 'Mint', swatch: '#6EB09C' },
  { id: 'mono', label: 'Ink', swatch: '#E5E5EA' }
];

type SettingsSection = 'appearance' | 'data' | 'tools';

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
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [weightDate, setWeightDate] = useState(toDateKey());
  const [weightVal, setWeightVal] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [storageUsage, setStorageUsage] = useState<string | null>(null);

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

  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [cfName, setCfName] = useState('');
  const [cfUnit, setCfUnit] = useState('1 serving');
  const [cfGramsPerUnit, setCfGramsPerUnit] = useState('100');
  const [cfKcal, setCfKcal] = useState('');
  const [cfP, setCfP] = useState('');
  const [cfF, setCfF] = useState('');
  const [cfC, setCfC] = useState('');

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
    setEditingFoodId(null);
    setCfName('');
    setCfUnit('1 serving');
    setCfGramsPerUnit('100');
    setCfKcal('');
    setCfP('');
    setCfF('');
    setCfC('');
  };

  const startEditCustomFood = (food: FoodItem) => {
    setEditingFoodId(food.id);
    setCfName(food.name);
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

    const win = window as unknown as {
      showSaveFilePicker?: (opts: {
        suggestedName?: string;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{
        createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
      }>;
    };

    if (typeof win.showSaveFilePicker === 'function') {
      try {
        const handle = await win.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'JSON Backup', accept: { 'application/json': ['.json'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(out);
        await writable.close();
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        downloadTextFile(out, filename, 'application/json');
      }
    } else {
      downloadTextFile(out, filename, 'application/json');
    }

    await db.putSettings({ ...settings, lastBackupAt: Date.now() });
    onReloadAll();
    setStatusMsg(passphrase.trim() ? 'Exported AES-GCM encrypted backup' : 'Exported JSON backup');
  };

  const handleExportCsv = async () => {
    const logs = await db.getAllLogs();
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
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
    setStatusMsg('Saved starting state and goal');
  };

  const sortedWeights = [...weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const latestWeight = sortedWeights[0]?.weightKg ?? null;
  const startDelta =
    settings.startWeightKg && latestWeight !== null
      ? Math.round((latestWeight - settings.startWeightKg) * 10) / 10
      : null;

  const themeMode = settings.themeMode ?? 'dark';
  const accentColor = settings.accentColor ?? 'blue';
  const desktopWidth = settings.desktopWidth ?? 'wide';
  const layoutDensity = settings.layoutDensity ?? 'comfortable';
  const showWeeklyChart = settings.showWeeklyChart ?? true;
  const showFastingTimer = settings.showFastingTimer ?? true;
  const adaptiveSurfaceTint = settings.adaptiveSurfaceTint ?? false;
  const goalReactiveAccent = settings.goalReactiveAccent ?? false;
  const customAccentHex = settings.customAccentHex ?? '#5C8EC4';

  return (
    <div class="space-y-4">
      <h1 class="text-2xl font-medium tracking-tight">Settings</h1>

      {/* Clean 3-tab Switcher */}
      <div class="grid grid-cols-3 gap-1 bg-[var(--surface)] p-1 rounded-2xl border border-[var(--border)]">
        {(
          [
            ['appearance', 'Appearance'],
            ['data', 'Data & Backup'],
            ['tools', 'Weight & Foods']
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            class={`py-2 rounded-xl text-xs font-medium transition-colors duration-150 ${
              section === id
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3.5 py-2.5">
          {statusMsg}
        </div>
      )}

      {section === 'appearance' && (
        <>
          <div class="card-surface rounded-2xl p-4 space-y-4">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="text-xs text-[var(--text-secondary)] mb-1.5">Theme</div>
                <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => onUpdateSettings({ themeMode: mode })}
                      class={`py-1.5 rounded-lg text-xs font-medium capitalize transition-colors duration-150 ${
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
                <div class="text-xs text-[var(--text-secondary)] mb-1.5">Spacing</div>
                <div class="grid grid-cols-2 gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
                  {(['comfortable', 'compact'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => onUpdateSettings({ layoutDensity: d })}
                      class={`py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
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
              <div class="grid grid-cols-5 gap-1.5">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onUpdateSettings({ accentColor: opt.id })}
                    class={`py-2 px-1.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors duration-150 ${
                      accentColor === opt.id
                        ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border-[var(--border-strong)]'
                        : 'bg-[var(--bg)] text-[var(--text-secondary)] border-[var(--border)]'
                    }`}
                  >
                    <span
                      class="w-2.5 h-2.5 rounded-full shrink-0 border border-[var(--border)]"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span class="truncate">{opt.label}</span>
                  </button>
                ))}
                <label
                  class={`py-2 px-1.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border cursor-pointer transition-colors duration-150 ${
                    accentColor === 'custom'
                      ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border-[var(--border-strong)]'
                      : 'bg-[var(--bg)] text-[var(--text-secondary)] border-[var(--border)]'
                  }`}
                >
                  <input
                    type="color"
                    value={customAccentHex}
                    onInput={(e) =>
                      onUpdateSettings({
                        accentColor: 'custom',
                        customAccentHex: (e.target as HTMLInputElement).value
                      })
                    }
                    class="sr-only"
                    aria-label="Pick custom accent color"
                  />
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0 border border-[var(--border)]"
                    style={{ backgroundColor: customAccentHex }}
                  />
                  <span>Pick</span>
                </label>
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
                    class={`py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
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

            <div class="space-y-2.5 pt-2 border-t border-[var(--border)]">
              {(
                [
                  ['showWeeklyChart', 'Show weekly chart on Dashboard', showWeeklyChart],
                  ['showFastingTimer', 'Show fasting timer in Log', showFastingTimer],
                  ['adaptiveSurfaceTint', 'Tint card surfaces with accent', adaptiveSurfaceTint],
                  ['goalReactiveAccent', 'Goal-reactive accent (slate → sage → amber)', goalReactiveAccent]
                ] as const
              ).map(([key, label, checked]) => (
                <label key={key} class="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      onUpdateSettings({ [key]: (e.target as HTMLInputElement).checked })
                    }
                    class="accent-[var(--accent)] w-4 h-4"
                  />
                </label>
              ))}
              <label class="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
                <span>Daily water goal</span>
                <select
                  aria-label="Daily water goal"
                  value={settings.waterGoalMl ?? 2500}
                  onChange={(e) =>
                    onUpdateSettings({ waterGoalMl: Number((e.target as HTMLSelectElement).value) })
                  }
                  class="h-8 px-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text-primary)] tabular-nums"
                >
                  {[2000, 2500, 3000, 3500, 4000].map((ml) => (
                    <option key={ml} value={ml}>
                      {(ml / 1000).toFixed(1)} L
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <form onSubmit={saveStartingState} class="card-surface rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <div class="text-sm font-medium">Starting state &amp; goal</div>
              <button
                type="button"
                onClick={() => onNavigateTab('plan')}
                class="px-2.5 py-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)]"
              >
                Open Plan
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="text-xs text-[var(--text-secondary)] block mb-1">Start weight (kg)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  placeholder="75"
                  value={startWeightInput}
                  onInput={(e) => setStartWeightInput((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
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
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <div class="min-w-0">
              <label class="text-xs text-[var(--text-secondary)] block mb-1">Start date</label>
              <input
                type="date"
                value={startDateInput}
                onInput={(e) => setStartDateInput((e.target as HTMLInputElement).value)}
                class="w-full min-w-0 max-w-full block appearance-none h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-xs"
              />
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-[11px] text-[var(--text-muted)] tabular-nums">
                {startDelta !== null
                  ? `Since start: ${startDelta > 0 ? '+' : ''}${startDelta.toFixed(1)} kg`
                  : `Target: ${plan.targetCalories} kcal · ${plan.targetProtein}g P`}
              </span>
              <button
                type="submit"
                class="h-9 px-4 rounded-full bg-[var(--accent)] border border-[var(--border-strong)] text-[var(--accent-ink)] text-xs font-medium shrink-0"
              >
                Save
              </button>
            </div>
          </form>
        </>
      )}

      {section === 'data' && (
        <>
          <div class="card-surface rounded-2xl p-4 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-sm font-medium">Where your data lives</span>
              {!settings.storagePersisted && (
                <button
                  onClick={handleRequestPersistence}
                  class="text-xs text-[var(--accent-text)] font-medium hover:underline"
                >
                  Enable persistence
                </button>
              )}
            </div>
            <div class="space-y-1.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-[var(--text-secondary)]">Storage</span>
                <span class="text-[var(--text-primary)]">This device only (IndexedDB)</span>
              </div>
              {storageUsage && (
                <div class="flex items-center justify-between">
                  <span class="text-[var(--text-secondary)]">Used space</span>
                  <span class="text-[var(--text-primary)] tabular-nums">{storageUsage}</span>
                </div>
              )}
              <div class="flex items-center justify-between">
                <span class="text-[var(--text-secondary)]">Permissions / Telemetry</span>
                <span class="text-[var(--text-primary)]">0 (Strict CSP)</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[var(--text-secondary)]">Last backup</span>
                <span class="text-[var(--text-primary)] tabular-nums">
                  {settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString() : 'Never'}
                </span>
              </div>
            </div>
            <p class="text-[11px] text-[var(--text-muted)] pt-1">
              Data never leaves your phone. On iPhone, a Home Screen PWA has separate storage from Safari tabs—export JSON before switching.
            </p>
          </div>

          <div class="card-surface rounded-2xl p-4 space-y-3">
            <div class="text-sm font-medium">Backup &amp; restore</div>
            <input
              type="password"
              placeholder="Optional encryption passphrase"
              value={passphrase}
              onInput={(e) => setPassphrase((e.target as HTMLInputElement).value)}
              class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-xs"
            />
            <div class="grid grid-cols-3 gap-2">
              <button
                onClick={handleExport}
                class="h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium"
              >
                Export JSON
              </button>
              <button
                onClick={handleExportCsv}
                class="h-10 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)]"
              >
                Export CSV
              </button>
              <label class="h-10 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center cursor-pointer">
                Import JSON
                <input type="file" accept=".json,application/json" onChange={handleImport} class="hidden" />
              </label>
            </div>
          </div>
        </>
      )}

      {section === 'tools' && (
        <>
          <form onSubmit={handleWeightSubmit} class="card-surface rounded-2xl p-4 space-y-3">
            <div class="text-sm font-medium">Log scale weight</div>
            <div class="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={weightDate}
                onInput={(e) => setWeightDate((e.target as HTMLInputElement).value)}
                class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-xs"
              />
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="Weight (kg)"
                value={weightVal}
                onInput={(e) => setWeightVal((e.target as HTMLInputElement).value)}
                class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              class="w-full h-10 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium"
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

          <form onSubmit={handleCustomFoodSubmit} class="card-surface rounded-2xl p-4 space-y-3">
            <div class="text-sm font-medium">Custom foods ({customFoods.length})</div>
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-2">
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Food name</label>
                <input
                  type="text"
                  placeholder="e.g. Mom's Sambar"
                  value={cfName}
                  onInput={(e) => setCfName((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-xs"
                />
              </div>
              <div>
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Grams / unit</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  placeholder="100"
                  value={cfGramsPerUnit}
                  onInput={(e) => setCfGramsPerUnit((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-2.5 text-xs tabular-nums"
                />
              </div>
            </div>
            <div>
              <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Serving label</label>
              <input
                type="text"
                placeholder="e.g. 1 katori"
                value={cfUnit}
                onInput={(e) => setCfUnit((e.target as HTMLInputElement).value)}
                class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3 text-xs"
              />
            </div>
            <div class="grid grid-cols-4 gap-2">
              <div>
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">kcal</label>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="120"
                  value={cfKcal}
                  onInput={(e) => setCfKcal((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Protein (g)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={cfP}
                  onInput={(e) => setCfP((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Fat (g)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={cfF}
                  onInput={(e) => setCfF((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label class="text-[11px] text-[var(--text-secondary)] block mb-1">Carbs (g)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="0"
                  value={cfC}
                  onInput={(e) => setCfC((e.target as HTMLInputElement).value)}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-xl px-2.5 text-xs tabular-nums"
                />
              </div>
            </div>
            <div class="flex gap-2">
              {editingFoodId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingFoodId(null);
                    setCfName('');
                    setCfUnit('1 serving');
                    setCfGramsPerUnit('100');
                    setCfKcal('');
                    setCfP('');
                    setCfF('');
                    setCfC('');
                  }}
                  class="px-4 h-10 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--text-secondary)] text-xs font-medium"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                class="flex-1 h-10 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-primary)] text-xs font-medium"
              >
                {editingFoodId ? 'Update custom food' : 'Save custom food'}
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
                      class="min-w-0 flex-1 text-left"
                    >
                      <div class="font-medium text-[var(--text-primary)] truncate">{food.name}</div>
                      <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {food.kcal} kcal · {food.unitLabel} ({food.gramsPerUnit}g) · Edit
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCustomFood(food.id);
                        if (editingFoodId === food.id) setEditingFoodId(null);
                        setStatusMsg(`Removed ${food.name}`);
                      }}
                      class="text-[var(--text-muted)] hover:text-[var(--danger)] p-1"
                      aria-label={`Delete ${food.name}`}
                    >
                      <IconClose size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
