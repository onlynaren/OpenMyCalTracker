import { useEffect, useMemo, useState } from 'preact/hooks';
import type { FoodCategory, FoodItem, LogEntry, PrepStyle, SavedRecipe } from '../types';
import { COMBO_PRESETS } from '../data/combos';
import { getFrequentFoods, scaleMacros, searchFoods } from '../engine/search';
import { formatHour } from '../engine/date';
import { IconArrowLeft, IconClose } from './Icons';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  allFoods: FoodItem[];
  logs: LogEntry[];
  recipes: SavedRecipe[];
  selectedDate: string;
  initialHour: number;
  onLogItems: (entries: Omit<LogEntry, 'id' | 'createdAt'>[]) => void;
  onDeleteRecipe: (id: string) => void;
}

export function QuickLogModal({
  isOpen,
  onClose,
  allFoods,
  logs,
  recipes,
  selectedDate,
  initialHour,
  onLogItems,
  onDeleteRecipe
}: Props) {
  const [tab, setTab] = useState<'search' | 'quick' | 'library'>('search');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | FoodCategory>('all');
  const [hour, setHour] = useState(initialHour);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [portionMode, setPortionMode] = useState<'grams' | 'unit'>('grams');
  const [grams, setGrams] = useState(100);
  const [gramsInput, setGramsInput] = useState('100');
  const [quantity, setQuantity] = useState(1);
  const [quantityInput, setQuantityInput] = useState('1');
  const [prepStyle, setPrepStyle] = useState<PrepStyle>('standard');

  useEffect(() => {
    if (isOpen) {
      setTab('search');
      setHour(initialHour);
      setSelectedFood(null);
      setPortionMode('grams');
      setGrams(100);
      setGramsInput('100');
      setQuantity(1);
      setQuantityInput('1');
      setPrepStyle('standard');
      setQaError(null);
    }
  }, [isOpen, initialHour]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Quick Add state
  const [qaName, setQaName] = useState('Quick Meal');
  const [qaKcal, setQaKcal] = useState('');
  const [qaP, setQaP] = useState('');
  const [qaF, setQaF] = useState('');
  const [qaC, setQaC] = useState('');
  const [qaError, setQaError] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const foodsById = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);
  const frequent = useMemo(() => {
    const base = getFrequentFoods(logs, foodsById, 8);
    return category === 'all' ? base : base.filter((f) => f.category === category);
  }, [logs, foodsById, category]);
  const filteredPool = useMemo(
    () => (category === 'all' ? allFoods : allFoods.filter((f) => f.category === category)),
    [allFoods, category]
  );
  const results = useMemo(() => searchFoods(filteredPool, query, 35), [filteredPool, query]);

  if (!isOpen) return null;

  const DISCRETE_UNIT_RE = /\b(scoop|egg|eggs|piece|pieces|slice|slices|cup|glass|pack|biscuit|biscuits|sandwich|idli|dosa|roti|paratha|vada|samosa|chapati|banana)\b/i;

  const selectFoodItem = (food: FoodItem) => {
    const baseGrams = food.gramsPerUnit || 100;
    const preferUnit = DISCRETE_UNIT_RE.test(food.unitLabel);
    setSelectedFood(food);
    setPortionMode(preferUnit ? 'unit' : 'grams');
    setGrams(baseGrams);
    setGramsInput(String(baseGrams));
    setQuantity(1);
    setQuantityInput('1');
    setPrepStyle('standard');
  };

  const effectiveQuantity =
    selectedFood && portionMode === 'grams'
      ? grams / (selectedFood.gramsPerUnit || 100)
      : quantity;

  const handleAddSelected = (keepOpen = false) => {
    if (!selectedFood) return;
    const m = scaleMacros(selectedFood, effectiveQuantity, prepStyle);
    const displayLabel =
      portionMode === 'grams' ? `${grams}g` : selectedFood.unitLabel;
    const displayQty = portionMode === 'grams' ? 1 : quantity;
    onLogItems([
      {
        date: selectedDate,
        hour,
        foodId: selectedFood.id,
        name: selectedFood.name,
        unitLabel: displayLabel,
        quantity: displayQty,
        prepStyle,
        ...m
      }
    ]);
    const loggedName = selectedFood.name;
    setSelectedFood(null);
    setQuantity(1);
    setPrepStyle('standard');
    if (keepOpen) {
      setAddedToast(`Added ${loggedName} (${m.kcal} kcal)`);
      window.setTimeout(() => setAddedToast(null), 2500);
    } else {
      onClose();
    }
  };

  const handleAddExtraGhee = () => {
    const ghee = foodsById.get('st_ghee');
    if (!ghee) return;
    onLogItems([
      {
        date: selectedDate,
        hour,
        foodId: ghee.id,
        name: '+ 1 tsp Ghee / Oil',
        unitLabel: ghee.unitLabel,
        quantity: 1,
        prepStyle: 'standard',
        kcal: ghee.kcal,
        protein: ghee.protein,
        carbs: ghee.carbs,
        fat: ghee.fat
      }
    ]);
  };

  const handleLogCombo = (
    name: string,
    items: Array<{ foodId: string; quantity: number; prepStyle: PrepStyle }>
  ) => {
    const gid = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entries: Omit<LogEntry, 'id' | 'createdAt'>[] = [];
    for (const item of items) {
      const f = foodsById.get(item.foodId);
      if (!f) continue;
      const m = scaleMacros(f, item.quantity, item.prepStyle);
      entries.push({
        date: selectedDate,
        hour,
        groupId: gid,
        groupName: name,
        foodId: f.id,
        name: f.name,
        unitLabel: f.unitLabel,
        quantity: item.quantity,
        prepStyle: item.prepStyle,
        ...m
      });
    }
    if (entries.length > 0) {
      onLogItems(entries);
      onClose();
    }
  };

  const handleQuickAddSubmit = (e: Event) => {
    e.preventDefault();
    const kcal = Number(qaKcal) || 0;
    const protein = Number(qaP) || 0;
    const fat = Number(qaF) || 0;
    const carbs = Number(qaC) || 0;
    if (kcal <= 0 && protein <= 0 && fat <= 0 && carbs <= 0) {
      setQaError('Enter calories or at least one macro');
      return;
    }
    setQaError(null);
    const computedKcal = kcal > 0 ? kcal : Math.round(protein * 4 + carbs * 4 + fat * 9);
    onLogItems([
      {
        date: selectedDate,
        hour,
        foodId: 'quick_add',
        name: qaName.trim() || 'Quick Add',
        unitLabel: '1 serving',
        quantity: 1,
        prepStyle: 'standard',
        kcal: computedKcal,
        protein,
        fat,
        carbs
      }
    ]);
    setQaKcal('');
    setQaP('');
    setQaF('');
    setQaC('');
    onClose();
  };

  const preview = selectedFood ? scaleMacros(selectedFood, effectiveQuantity, prepStyle) : null;

  return (
    <div
      class="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Log food"
        class="w-full max-w-md bg-[var(--bg)] border-t sm:border border-[var(--border)] rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden animate-[sheetUp_180ms_var(--ease-out)]"
      >
        {/* Top Bar */}
        <div class="px-4 py-3 flex items-center justify-between gap-2 border-b border-[var(--border)]">
          <div class="flex items-center gap-2.5">
            <button
              onClick={onClose}
              class="w-8 h-8 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150 shrink-0"
              aria-label="Close"
            >
              <IconClose size={16} />
            </button>
            <span class="text-sm font-medium text-[var(--text-primary)]">Log food</span>
          </div>
          <select
            aria-label="Meal hour"
            value={hour}
            onChange={(e) => setHour(Number((e.target as HTMLSelectElement).value))}
            class="h-8 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-xs font-medium text-[var(--text-primary)] leading-none"
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {formatHour(h)}
              </option>
            ))}
          </select>
        </div>

        {/* Selected Food Detail Drawer */}
        {selectedFood && preview ? (
          <div class="p-4 space-y-4 overflow-y-auto">
            <button
              onClick={() => setSelectedFood(null)}
              class="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors duration-150"
            >
              <IconArrowLeft size={14} />
              <span>Back to search</span>
            </button>

            <div>
              <h2 class="text-lg font-medium">{selectedFood.name}</h2>
              <p class="text-xs text-[var(--text-secondary)]">Base serving: {selectedFood.unitLabel}</p>
            </div>

            {/* Portion */}
            <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-3">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex gap-1 bg-[var(--bg)] p-1 rounded-xl border border-[var(--border)]">
                  {(['grams', 'unit'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setPortionMode(m)}
                      class={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors duration-150 ${
                        portionMode === m
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {m === 'grams' ? 'Grams (g)' : 'Unit'}
                    </button>
                  ))}
                </div>
                {portionMode === 'grams' ? (
                  <div class="flex items-center gap-1">
                    {[50, 100, 150, 200, 250].map((g) => (
                      <button
                        key={g}
                        onClick={() => {
                          setGrams(g);
                          setGramsInput(String(g));
                        }}
                        class={`px-2 py-1 rounded-lg text-[11px] font-medium tabular-nums ${
                          grams === g
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {g}g
                      </button>
                    ))}
                  </div>
                ) : (
                  <div class="flex items-center gap-1">
                    {[0.5, 1, 1.5, 2, 3].map((q) => (
                      <button
                        key={q}
                        onClick={() => {
                          setQuantity(q);
                          setQuantityInput(String(q));
                        }}
                        class={`px-2 py-1 rounded-lg text-[11px] font-medium tabular-nums ${
                          quantity === q
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {q}×
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {portionMode === 'grams' ? (
                <input
                  type="number"
                  inputMode="decimal"
                  step="5"
                  min="1"
                  value={gramsInput}
                  onInput={(e) => {
                    const raw = (e.target as HTMLInputElement).value;
                    setGramsInput(raw);
                    const n = Number(raw);
                    if (raw !== '' && !Number.isNaN(n) && n >= 1) {
                      setGrams(n);
                    }
                  }}
                  onBlur={() => {
                    const n = Number(gramsInput);
                    const clamped =
                      gramsInput === '' || Number.isNaN(n) ? grams : Math.max(1, n);
                    setGrams(clamped);
                    setGramsInput(String(clamped));
                  }}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                />
              ) : (
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.25"
                  min="0.25"
                  value={quantityInput}
                  onInput={(e) => {
                    const raw = (e.target as HTMLInputElement).value;
                    setQuantityInput(raw);
                    const n = Number(raw);
                    if (raw !== '' && !Number.isNaN(n) && n >= 0.25) {
                      setQuantity(n);
                    }
                  }}
                  onBlur={() => {
                    const n = Number(quantityInput);
                    const clamped =
                      quantityInput === '' || Number.isNaN(n) ? quantity : Math.max(0.25, n);
                    setQuantity(clamped);
                    setQuantityInput(String(clamped));
                  }}
                  class="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                />
              )}
            </div>

            {/* Preparation Style Modifier */}
            {selectedFood.prepScalable && (
              <div class="bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] space-y-2">
                <div class="text-xs text-[var(--text-secondary)]">Cooking style / oil & ghee</div>
                <div class="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['home', 'Home / Light'],
                      ['standard', 'Standard'],
                      ['restaurant', 'Hotel / Ghee']
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      onClick={() => setPrepStyle(val)}
                      class={`py-2 rounded-[10px] text-xs font-medium border transition-colors duration-150 ${
                        prepStyle === val
                          ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)]'
                          : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Macro Preview */}
            <div class="grid grid-cols-4 gap-2 bg-[var(--surface)] rounded-2xl p-4 border border-[var(--border)] text-center tabular-nums">
              <div>
                <div class="text-lg font-medium">{preview.kcal}</div>
                <div class="text-[11px] text-[var(--text-secondary)]">kcal</div>
              </div>
              <div>
                <div class="text-lg font-medium text-[#C86D6D]">{preview.protein}g</div>
                <div class="text-[11px] text-[var(--text-secondary)]">Protein</div>
              </div>
              <div>
                <div class="text-lg font-medium text-[#D49B4B]">{preview.fat}g</div>
                <div class="text-[11px] text-[var(--text-secondary)]">Fat</div>
              </div>
              <div>
                <div class="text-lg font-medium text-[#5B9A6F]">{preview.carbs}g</div>
                <div class="text-[11px] text-[var(--text-secondary)]">Carbs</div>
              </div>
            </div>

            <div class="flex gap-2">
              {selectedFood.prepScalable && (
                <button
                  onClick={handleAddExtraGhee}
                  class="px-3 h-11 rounded-[10px] bg-[var(--surface-raised)] text-xs text-[var(--text-secondary)] border border-[var(--border)] hover:text-[var(--text-primary)] transition-colors duration-150 shrink-0"
                >
                  +1 tsp Ghee
                </button>
              )}
              <button
                onClick={() => handleAddSelected(true)}
                class="px-3 h-11 rounded-[10px] bg-[var(--surface-raised)] text-xs text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg)] transition-colors duration-150 shrink-0"
              >
                Add & more
              </button>
              <button
                onClick={() => handleAddSelected(false)}
                class="flex-1 h-11 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-medium text-sm transition-opacity duration-150 hover:opacity-90"
              >
                Log {preview.kcal} kcal
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode Tabs */}
            {addedToast && (
              <div class="mx-4 mt-3 bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent)] text-xs rounded-xl px-3 py-2">
                {addedToast}
              </div>
            )}
            <div class="px-4 pt-3 flex gap-2">
              {(
                [
                  ['search', 'Search'],
                  ['library', 'Combos & library'],
                  ['quick', 'Quick add']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  class={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors duration-150 ${
                    tab === id
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'search' && (
              <div class="p-4 flex-1 overflow-y-auto space-y-3">
                <input
                  type="text"
                  value={query}
                  onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                  placeholder="Search idli, dosa, thayir, sambar, biryani"
                  autofocus
                  class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />

                <div class="relative">
                  <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 pr-6">
                    {(
                      [
                        ['all', 'All'],
                        ['south_breakfast', 'Breakfast'],
                        ['south_sides', 'Sides'],
                        ['rice_meals', 'Rice/Meals'],
                        ['pan_indian', 'Pan-Indian'],
                        ['snacks_beverages', 'Snacks'],
                        ['staples_protein', 'Protein']
                      ] as const
                    ).map(([cat, label]) => (
                      <button
                        key={cat}
                        onClick={() => setCategory(cat)}
                        class={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 border transition-colors duration-150 ${
                          category === cat
                            ? 'bg-[var(--accent)]/15 text-[var(--accent)] border-[var(--accent)]/40'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--bg)] to-transparent" />
                </div>

                {!query && frequent.length > 0 && (
                  <div class="space-y-2">
                    <div class="text-xs font-medium text-[var(--text-secondary)]">
                      Recent & frequent
                    </div>
                    {frequent.map((f) => (
                      <button
                        key={`freq_${f.id}`}
                        onClick={() => selectFoodItem(f)}
                        class="w-full text-left bg-[var(--surface)] hover:bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl px-3 py-2.5 flex items-center justify-between transition-colors duration-150"
                      >
                        <div class="min-w-0 pr-2">
                          <div class="text-sm font-medium truncate">{f.name}</div>
                          <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {f.unitLabel} · {f.protein}P {f.fat}F {f.carbs}C
                          </div>
                        </div>
                        <span class="text-sm font-medium tabular-nums shrink-0">{f.kcal} kcal</span>
                      </button>
                    ))}
                  </div>
                )}

                <div class="space-y-2">
                  <div class="text-xs font-medium text-[var(--text-secondary)]">
                    {query ? `Results (${results.length})` : 'Indian & South Indian foods'}
                  </div>
                  {results
                    .filter((f) => query || !frequent.some((fq) => fq.id === f.id))
                    .map((f) => (
                      <button
                        key={f.id}
                        onClick={() => selectFoodItem(f)}
                        class="w-full text-left bg-[var(--surface)] hover:bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl px-3 py-2.5 flex items-center justify-between transition-colors duration-150"
                      >
                        <div class="min-w-0 pr-2">
                          <div class="text-sm font-medium truncate">{f.name}</div>
                          <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {f.unitLabel} · {f.protein}P {f.fat}F {f.carbs}C
                          </div>
                        </div>
                        <span class="text-sm font-medium tabular-nums shrink-0">{f.kcal} kcal</span>
                      </button>
                    ))}
                  {results.length === 0 && (
                    <div class="text-center py-6 space-y-2">
                      <div class="text-xs text-[var(--text-secondary)]">
                        No match found for &ldquo;{query.trim()}&rdquo;.
                      </div>
                      {query.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setQaName(query.trim());
                            setTab('quick');
                          }}
                          class="px-3.5 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium transition-opacity duration-150 hover:opacity-90"
                        >
                          Quick add &ldquo;{query.trim()}&rdquo;
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'library' && (
              <div class="p-4 flex-1 overflow-y-auto space-y-3">
                <div class="text-xs font-medium text-[var(--text-secondary)]">
                  1-tap South & Pan-Indian combos
                </div>
                {COMBO_PRESETS.map((c) => {
                  const totals = c.items.reduce(
                    (acc, item) => {
                      const f = foodsById.get(item.foodId);
                      if (!f) return acc;
                      const m = scaleMacros(f, item.quantity, item.prepStyle);
                      return {
                        kcal: acc.kcal + m.kcal,
                        p: acc.p + m.protein,
                        f: acc.f + m.fat,
                        c: acc.c + m.carbs
                      };
                    },
                    { kcal: 0, p: 0, f: 0, c: 0 }
                  );
                  return (
                    <button
                      key={c.id}
                      onClick={() => handleLogCombo(c.name, c.items)}
                      class="w-full text-left bg-[var(--surface)] hover:bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl p-3 flex items-center justify-between gap-3 transition-colors duration-150"
                    >
                      <div class="min-w-0">
                        <div class="text-sm font-medium text-[var(--text-primary)]">{c.name}</div>
                        <div class="text-xs text-[var(--text-secondary)] mt-0.5">{c.subtitle}</div>
                        <div class="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                          {Math.round(totals.p)}P {Math.round(totals.f)}F {Math.round(totals.c)}C
                        </div>
                      </div>
                      <span class="text-sm font-medium tabular-nums shrink-0">
                        {Math.round(totals.kcal)} kcal
                      </span>
                    </button>
                  );
                })}

                {recipes.length > 0 && (
                  <>
                    <div class="text-xs font-medium text-[var(--text-secondary)] pt-2">
                      Your saved recipes
                    </div>
                    {recipes.map((r) => (
                      <div
                        key={r.id}
                        class="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl p-3 flex items-center justify-between gap-2"
                      >
                        <button
                          onClick={() => handleLogCombo(r.name, r.items)}
                          class="flex-1 text-left min-w-0 hover:opacity-80 transition-opacity duration-150"
                        >
                          <div class="text-sm font-medium truncate">{r.name}</div>
                          <div class="text-xs text-[var(--text-secondary)]">{r.items.length} items</div>
                        </button>
                        <button
                          onClick={() => onDeleteRecipe(r.id)}
                          class="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 transition-colors duration-150"
                          aria-label={`Delete recipe ${r.name}`}
                        >
                          <IconClose size={14} />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {tab === 'quick' && (
              <form onSubmit={handleQuickAddSubmit} class="p-4 space-y-3">
                <div>
                  <label class="text-xs text-[var(--text-secondary)] block mb-1">Meal name</label>
                  <input
                    type="text"
                    value={qaName}
                    onInput={(e) => setQaName((e.target as HTMLInputElement).value)}
                    placeholder="Label (e.g., Home Dinner)"
                    class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm"
                  />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="text-xs text-[var(--text-secondary)] block mb-1">Calories (kcal)</label>
                    <input
                      type="number"
                      placeholder="e.g. 350"
                      value={qaKcal}
                      onInput={(e) => setQaKcal((e.target as HTMLInputElement).value)}
                      class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label class="text-xs text-[var(--text-secondary)] block mb-1">
                      Protein (g) <span class="text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <input
                      type="number"
                      placeholder="0"
                      value={qaP}
                      onInput={(e) => setQaP((e.target as HTMLInputElement).value)}
                      class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label class="text-xs text-[var(--text-secondary)] block mb-1">
                      Fat (g) <span class="text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <input
                      type="number"
                      placeholder="0"
                      value={qaF}
                      onInput={(e) => setQaF((e.target as HTMLInputElement).value)}
                      class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label class="text-xs text-[var(--text-secondary)] block mb-1">
                      Carbs (g) <span class="text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <input
                      type="number"
                      placeholder="0"
                      value={qaC}
                      onInput={(e) => setQaC((e.target as HTMLInputElement).value)}
                      class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>
                {qaError && (
                  <div class="text-xs text-[var(--danger)]">{qaError}</div>
                )}
                <button
                  type="submit"
                  disabled={!qaKcal || Number(qaKcal) <= 0}
                  class={`w-full h-11 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] font-medium text-sm transition-opacity duration-150 ${
                    !qaKcal || Number(qaKcal) <= 0
                      ? 'opacity-45 cursor-not-allowed'
                      : 'hover:opacity-90'
                  }`}
                >
                  Log quick add
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
