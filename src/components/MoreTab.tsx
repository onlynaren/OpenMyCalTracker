import { useState } from 'preact/hooks';
import type { AppSettings, FoodItem, WeightEntry } from '../types';
import { db } from '../db/storage';
import { decryptBackupJson, encryptBackupJson, type EncryptedBackupEnvelope } from '../db/crypto';
import { toDateKey } from '../engine/date';

interface Props {
  weights: WeightEntry[];
  customFoods: FoodItem[];
  settings: AppSettings;
  onSaveWeight: (entry: WeightEntry) => void;
  onAddCustomFood: (food: FoodItem) => void;
  onReloadAll: () => void;
}

export function MoreTab({
  weights,
  customFoods,
  settings,
  onSaveWeight,
  onAddCustomFood,
  onReloadAll
}: Props) {
  const [weightDate, setWeightDate] = useState(toDateKey());
  const [weightVal, setWeightVal] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Custom food form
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
      id: `custom_${Date.now()}`,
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
    setCfName('');
    setCfGramsPerUnit('100');
    setCfKcal('');
    setCfP('');
    setCfF('');
    setCfC('');
    setStatusMsg('Added custom food to offline library');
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
    downloadTextFile([header, ...rows].join('\n'), `openmycaltracker-logs-${toDateKey()}.csv`, 'text/csv;charset=utf-8');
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

  const sortedWeights = [...weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

  return (
    <div class="space-y-4 pb-24">
      <h1 class="text-2xl font-medium tracking-tight">More</h1>

      {statusMsg && (
        <div class="bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs rounded-xl px-3 py-2">
          {statusMsg}
        </div>
      )}

      {/* Privacy & Security */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-2.5">
        <div class="text-sm font-medium">Privacy and security</div>
        <div class="space-y-1.5 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Permissions requested</span>
            <span class="text-[var(--text-primary)] tabular-nums">0</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Telemetry and external APIs</span>
            <span class="text-[var(--text-primary)]">0 (CSP enforced)</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Storage durability</span>
            <span class="text-[var(--text-primary)]">
              {settings.storagePersisted ? 'Persistent IndexedDB' : 'Standard IndexedDB'}
            </span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-[var(--text-secondary)]">Last backup</span>
            <span class="text-[var(--text-primary)] tabular-nums">
              {settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString() : 'Never'}
            </span>
          </div>
        </div>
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
        <div class="grid grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="Name (e.g. Mom's Sambar)"
            value={cfName}
            onInput={(e) => setCfName((e.target as HTMLInputElement).value)}
            class="col-span-2 h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
          />
          <input
            type="number"
            min="1"
            placeholder="g/unit"
            value={cfGramsPerUnit}
            onInput={(e) => setCfGramsPerUnit((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
            title="Grams per unit"
          />
        </div>
        <input
          type="text"
          placeholder="Unit (e.g. 1 katori)"
          value={cfUnit}
          onInput={(e) => setCfUnit((e.target as HTMLInputElement).value)}
          class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
        />
        <div class="grid grid-cols-4 gap-2">
          <input
            type="number"
            placeholder="kcal"
            value={cfKcal}
            onInput={(e) => setCfKcal((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
          />
          <input
            type="number"
            placeholder="P (g)"
            value={cfP}
            onInput={(e) => setCfP((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
          />
          <input
            type="number"
            placeholder="F (g)"
            value={cfF}
            onInput={(e) => setCfF((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
          />
          <input
            type="number"
            placeholder="C (g)"
            value={cfC}
            onInput={(e) => setCfC((e.target as HTMLInputElement).value)}
            class="h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
          />
        </div>
        <button
          type="submit"
          class="w-full h-10 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-primary)] text-xs font-medium transition-colors duration-150 hover:border-[var(--border-strong)]"
        >
          Save to offline library
        </button>
      </form>

      {/* Encrypted Backup & Restore */}
      <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3">
        <div class="text-sm font-medium">Backup and restore (JSON / AES-GCM)</div>
        <input
          type="password"
          placeholder="Optional encryption passphrase"
          value={passphrase}
          onInput={(e) => setPassphrase((e.target as HTMLInputElement).value)}
          class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
        />
        <div class="grid grid-cols-3 gap-2">
          <button
            onClick={handleExport}
            class="h-10 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            Export JSON
          </button>
          <button
            onClick={handleExportCsv}
            class="h-10 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            Export CSV
          </button>
          <label class="h-10 rounded-[10px] bg-[var(--surface-raised)] border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors duration-150 hover:border-[var(--border-strong)]">
            Import JSON
            <input type="file" accept=".json,application/json" onChange={handleImport} class="hidden" />
          </label>
        </div>
        <p class="text-[11px] text-[var(--text-muted)]">
          Recommended: export weekly (or at least monthly). On iPhone/Safari, delete older backup files in the Files app manually.
        </p>
      </div>
    </div>
  );
}
