import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FoodCategory, FoodItem, LogEntry, PrepStyle, SavedRecipe } from '../types';
import { COMBO_PRESETS } from '../data/combos';
import { getFrequentFoods, scaleMacros, searchFoods } from '../engine/search';
import { parseFoodsFromText, parseNutritionText } from '../engine/nutritionParser';
import { formatHour } from '../engine/date';
import { IconArrowLeft, IconClose, IconSearch } from './Icons';
import { Switch } from './Switch';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  allFoods: FoodItem[];
  logs: LogEntry[];
  recipes: SavedRecipe[];
  selectedDate: string;
  initialHour: number;
  onLogItems: (entries: Omit<LogEntry, 'id' | 'createdAt'>[]) => void;
  onAddCustomFood: (food: FoodItem) => void;
  onDeleteRecipe: (id: string) => void;
  onUpdateRecipe?: (recipe: SavedRecipe) => void;
  pinnedFoodIds?: string[];
  onTogglePinFood?: (foodId: string) => void;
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
  onAddCustomFood,
  onDeleteRecipe,
  onUpdateRecipe,
  pinnedFoodIds = [],
  onTogglePinFood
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
  const [vpBox, setVpBox] = useState<{ top: number; height: number } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    if (!isOpen && wasOpenRef.current) {
      openerRef.current?.focus();
      openerRef.current = null;
    }
    wasOpenRef.current = isOpen;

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
      setQaWords('');
      setQaName('');
      setQaNameManual(false);
      setQaUnit('1 serving');
      setQaGramsPerUnit('100');
      setQaKcal('');
      setQaP('');
      setQaF('');
      setQaC('');
      setSaveToLibrary(false);
      setQaError(null);
      window.setTimeout(() => {
        if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
          searchInputRef.current?.focus();
        } else {
          dialogRef.current?.focus();
        }
      }, 20);
    }
  }, [isOpen, initialHour]);

  useEffect(() => {
    if (!isOpen) {
      setVpBox(null);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) {
        setVpBox({ top: vv.offsetTop, height: vv.height });
      }
    };
    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    return () => {
      document.body.style.overflow = prevOverflow;
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === dialogRef.current) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Quick Add state
  const [qaWords, setQaWords] = useState('');
  const [qaName, setQaName] = useState('');
  const [qaNameManual, setQaNameManual] = useState(false);
  const [qaUnit, setQaUnit] = useState('1 serving');
  const [qaGramsPerUnit, setQaGramsPerUnit] = useState('100');
  const [qaKcal, setQaKcal] = useState('');
  const [qaP, setQaP] = useState('');
  const [qaF, setQaF] = useState('');
  const [qaC, setQaC] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeScale, setRecipeScale] = useState<number>(1);

  const foodsById = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);
  const freqCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of logs) counts.set(l.foodId, (counts.get(l.foodId) ?? 0) + 1);
    return counts;
  }, [logs]);
  const pinnedSet = useMemo(() => new Set(pinnedFoodIds), [pinnedFoodIds]);
  const pinnedFoods = useMemo(() => {
    const list = pinnedFoodIds
      .map((id) => foodsById.get(id))
      .filter((f): f is FoodItem => Boolean(f));
    return category === 'all' ? list : list.filter((f) => f.category === category);
  }, [pinnedFoodIds, foodsById, category]);
  const frequent = useMemo(() => {
    const base = getFrequentFoods(logs, foodsById, 8);
    return category === 'all' ? base : base.filter((f) => f.category === category);
  }, [logs, foodsById, category]);
  const filteredPool = useMemo(
    () => (category === 'all' ? allFoods : allFoods.filter((f) => f.category === category)),
    [allFoods, category]
  );
  const results = useMemo(() => {
    const base = searchFoods(filteredPool, query, 35);
    if (!query.trim()) {
      return [...base].sort((a, b) => (freqCounts.get(b.id) ?? 0) - (freqCounts.get(a.id) ?? 0));
    }
    return base;
  }, [filteredPool, query, freqCounts]);

  if (!isOpen) return null;

  const DISCRETE_UNIT_RE = /\b(scoop|egg|eggs|piece|pieces|slice|slices|cup|glass|pack|biscuit|biscuits|sandwich|idli|dosa|roti|paratha|vada|samosa|chapati|banana|burger|pizza|pie|roll|wrap|nuggets|fries|wings|puff|bar|can)\b/i;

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
    items: Array<{ foodId: string; quantity: number; prepStyle: PrepStyle }>,
    scale = 1
  ) => {
    const gid = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entries: Omit<LogEntry, 'id' | 'createdAt'>[] = [];
    for (const item of items) {
      const f = foodsById.get(item.foodId);
      if (!f) continue;
      const qty = Math.round(item.quantity * scale * 100) / 100;
      if (qty <= 0) continue;
      const m = scaleMacros(f, qty, item.prepStyle);
      entries.push({
        date: selectedDate,
        hour,
        groupId: gid,
        groupName: scale === 1 ? name : `${name} (${scale}×)`,
        foodId: f.id,
        name: f.name,
        unitLabel: f.unitLabel,
        quantity: qty,
        prepStyle: item.prepStyle,
        ...m
      });
    }
    if (entries.length > 0) {
      onLogItems(entries);
      onClose();
    }
  };

  const handleQaWordsInput = (val: string) => {
    setQaWords(val);
    setQaError(null);
    const parsed = parseNutritionText(val);
    const hasMacros =
      parsed.kcal !== undefined ||
      parsed.protein !== undefined ||
      parsed.fat !== undefined ||
      parsed.carbs !== undefined;
    if (hasMacros) {
      if (parsed.kcal !== undefined) setQaKcal(String(parsed.kcal));
      if (parsed.protein !== undefined) setQaP(String(parsed.protein));
      if (parsed.fat !== undefined) setQaF(String(parsed.fat));
      if (parsed.carbs !== undefined) setQaC(String(parsed.carbs));
      if (parsed.name && !qaNameManual) setQaName(parsed.name);
      if (parsed.gramsPerUnit !== undefined) setQaGramsPerUnit(String(parsed.gramsPerUnit));
      if (parsed.unitLabel) setQaUnit(parsed.unitLabel);
      return;
    }
    const fromFoods = parseFoodsFromText(val, allFoods);
    if (fromFoods) {
      setQaKcal(String(fromFoods.kcal));
      setQaP(String(fromFoods.protein));
      setQaF(String(fromFoods.fat));
      setQaC(String(fromFoods.carbs));
      if (!qaNameManual) setQaName(fromFoods.name);
      setQaUnit(fromFoods.unitLabel);
      setQaGramsPerUnit(String(fromFoods.gramsPerUnit));
    }
  };

  const resetQuickAdd = () => {
    setQaWords('');
    setQaName('');
    setQaNameManual(false);
    setQaUnit('1 serving');
    setQaGramsPerUnit('100');
    setQaKcal('');
    setQaP('');
    setQaF('');
    setQaC('');
    setQaError(null);
  };

  const buildQuickValues = () => {
    const kcal = Number(qaKcal) || 0;
    const protein = Number(qaP) || 0;
    const fat = Number(qaF) || 0;
    const carbs = Number(qaC) || 0;
    const hasValues = kcal > 0 || protein > 0 || fat > 0 || carbs > 0;
    const computedKcal = kcal > 0 ? Math.round(kcal) : Math.round(protein * 4 + carbs * 4 + fat * 9);
    const unitLabel = qaUnit.trim() || '1 serving';
    const gramsPerUnit = Math.max(1, Number(qaGramsPerUnit) || 100);
    return { hasValues, computedKcal, protein, fat, carbs, unitLabel, gramsPerUnit };
  };

  const saveQuickToLibrary = (vals: ReturnType<typeof buildQuickValues>): FoodItem => {
    const food: FoodItem = {
      id: `custom_${Date.now()}`,
      name: qaName.trim(),
      category: 'pan_indian',
      unitLabel: vals.unitLabel,
      gramsPerUnit: vals.gramsPerUnit,
      kcal: vals.computedKcal,
      protein: vals.protein,
      fat: vals.fat,
      carbs: vals.carbs,
      isCustom: true
    };
    onAddCustomFood(food);
    return food;
  };

  const handleQuickAddSubmit = (e: Event) => {
    e.preventDefault();
    const vals = buildQuickValues();
    if (!vals.hasValues) {
      setQaError('Enter calories or at least one macro');
      return;
    }
    setQaError(null);
    const savedFood = saveToLibrary && qaName.trim() ? saveQuickToLibrary(vals) : null;
    onLogItems([
      {
        date: selectedDate,
        hour,
        foodId: savedFood ? savedFood.id : 'quick_add',
        name: savedFood ? savedFood.name : qaName.trim() || 'Quick Add',
        unitLabel: savedFood ? savedFood.unitLabel : vals.unitLabel,
        quantity: 1,
        prepStyle: 'standard',
        kcal: vals.computedKcal,
        protein: vals.protein,
        fat: vals.fat,
        carbs: vals.carbs
      }
    ]);
    resetQuickAdd();
    onClose();
  };

  const preview = selectedFood ? scaleMacros(selectedFood, effectiveQuantity, prepStyle) : null;

  return (
    <div
      class="fixed inset-x-0 top-0 bottom-0 z-50 bg-black/75 flex items-end sm:items-center justify-center"
      style={
        vpBox
          ? { top: `${vpBox.top}px`, height: `${vpBox.height}px`, bottom: 'auto' }
          : undefined
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Log food"
        class="w-full max-w-md bg-[var(--bg)] border-t sm:border border-[var(--border)] rounded-t-[22px] sm:rounded-2xl max-h-[92%] flex flex-col overflow-hidden animate-[sheetUp_180ms_var(--ease-out)] focus:outline-none"
      >
        {/* iOS Sheet Grabber */}
        <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <span class="w-9 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>
        {/* Top Bar */}
        <div class="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--border)]">
          <div class="flex items-center gap-1.5">
            <button
              onClick={onClose}
              class="w-11 h-11 md:w-9 md:h-9 -ml-2 md:ml-0 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150 shrink-0"
              aria-label="Close"
            >
              <IconClose size={16} />
            </button>
            <span class="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Log food</span>
          </div>
          <select
            aria-label="Meal hour"
            value={hour}
            onChange={(e) => setHour(Number((e.target as HTMLSelectElement).value))}
            class="h-10 md:h-9 px-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] text-xs font-medium text-[var(--text-primary)] shrink-0"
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
                          ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent-text)]'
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
              <div class="mx-4 mt-3 bg-[var(--surface-raised)] border border-[var(--border-strong)] text-[var(--accent-text)] text-xs rounded-xl px-3 py-2">
                {addedToast}
              </div>
            )}
            <div class="px-4 pt-3">
              <div class="grid grid-cols-3 gap-1 bg-[var(--surface)] p-1 rounded-xl border border-[var(--border)]">
                {(
                  [
                    ['search', 'Search'],
                    ['library', 'Combos'],
                    ['quick', 'Quick add']
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    class={`min-h-[38px] rounded-lg text-xs font-medium transition-colors duration-150 ${
                      tab === id
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {tab === 'search' && (
              <div class="flex-1 flex flex-col min-h-0">
                <div class="px-4 pt-3 pb-2 space-y-2.5 shrink-0 border-b border-[var(--border)]/60">
                  <div class="relative">
                    <IconSearch
                      size={16}
                      class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                    />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
                      placeholder="Search idli, dosa, sambar, biryani"
                      class="w-full h-11 bg-[var(--surface)] border border-[var(--border)] rounded-xl pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)]"
                    />
                  </div>

                  <div class="relative">
                    <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-8">
                      {(
                        [
                          ['all', 'All'],
                          ['south_breakfast', 'Breakfast'],
                          ['south_sides', 'Sides'],
                          ['rice_meals', 'Rice/Meals'],
                          ['pan_indian', 'Pan-Indian'],
                          ['fast_food', 'Fast Food'],
                          ['snacks_beverages', 'Snacks'],
                          ['staples_protein', 'Protein']
                        ] as const
                      ).map(([cat, label]) => (
                        <button
                          key={cat}
                          onClick={() => setCategory(cat)}
                          class={`px-3 min-h-[36px] rounded-lg text-[11px] font-medium shrink-0 border transition-colors duration-150 ${
                            category === cat
                              ? 'bg-[var(--accent)]/15 text-[var(--accent-text)] border-[var(--accent)]/40'
                              : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--bg)] to-transparent" />
                  </div>
                </div>

                <div class="p-4 flex-1 overflow-y-auto space-y-3">

                {(() => {
                  const renderFoodRow = (f: FoodItem, rowKey: string) => {
                    const isPinned = pinnedSet.has(f.id);
                    return (
                      <div
                        key={rowKey}
                        class="w-full bg-[var(--surface)] hover:bg-[var(--surface-raised)] border border-[var(--border)] rounded-xl flex items-center transition-colors duration-150 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => selectFoodItem(f)}
                          class="flex-1 min-w-0 text-left px-3 py-2.5 flex items-center justify-between"
                        >
                          <div class="min-w-0 pr-2">
                            <div class="text-sm font-medium truncate flex items-center gap-1.5">
                              <span class="truncate">{f.name}</span>
                              {f.isCustom && (
                                <span class="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent-text)] shrink-0">
                                  Local
                                </span>
                              )}
                            </div>
                            <div class="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              {f.unitLabel} · {f.protein}P {f.fat}F {f.carbs}C
                            </div>
                          </div>
                          <span class="text-sm font-medium tabular-nums shrink-0">{f.kcal} kcal</span>
                        </button>
                        {onTogglePinFood && (
                          <button
                            type="button"
                            onClick={() => onTogglePinFood(f.id)}
                            aria-label={isPinned ? `Unpin ${f.name}` : `Pin ${f.name}`}
                            title={isPinned ? 'Unpin favorite' : 'Pin favorite'}
                            class={`min-w-[44px] min-h-[44px] flex items-center justify-center border-l border-[var(--border)] text-xs transition-colors ${
                              isPinned
                                ? 'text-[var(--accent-text)] bg-[var(--accent)]/10'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {isPinned ? '★' : '☆'}
                          </button>
                        )}
                      </div>
                    );
                  };

                  return (
                    <>
                      {!query && pinnedFoods.length > 0 && (
                        <div class="space-y-2">
                          <div class="text-xs font-medium text-[var(--text-secondary)]">Pinned</div>
                          {pinnedFoods.map((f) => renderFoodRow(f, `pin_${f.id}`))}
                        </div>
                      )}

                      {!query && frequent.length > 0 && (
                        <div class="space-y-2">
                          <div class="text-xs font-medium text-[var(--text-secondary)]">
                            Recent & frequent
                          </div>
                          {frequent.map((f) => renderFoodRow(f, `freq_${f.id}`))}
                        </div>
                      )}

                      <div class="space-y-2">
                        <div class="text-xs font-medium text-[var(--text-secondary)]">
                          {query ? `Results (${results.length})` : 'Food library'}
                        </div>
                        {results
                          .filter(
                            (f) => query || (!pinnedSet.has(f.id) && !frequent.some((fq) => fq.id === f.id))
                          )
                          .map((f) => renderFoodRow(f, f.id))}
                      </div>
                    </>
                  );
                })()}
                  {results.length === 0 && (
                    <div class="text-center py-4 space-y-2.5">
                      <div class="text-xs text-[var(--text-secondary)]">
                        No match found for &ldquo;{query.trim()}&rdquo;.
                      </div>
                      {query.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setQaName(query.trim());
                            setQaNameManual(true);
                            setSaveToLibrary(true);
                            setTab('quick');
                          }}
                          class="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-medium transition-opacity duration-150 hover:opacity-90"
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
                    {recipes.map((r) => {
                      const isEditing = editingRecipeId === r.id;
                      const activeScale = isEditing ? recipeScale : 1;
                      const totalKcal = Math.round(
                        r.items.reduce((sum, item) => {
                          const f = foodsById.get(item.foodId);
                          return f ? sum + scaleMacros(f, item.quantity * activeScale, item.prepStyle).kcal : sum;
                        }, 0)
                      );
                      return (
                        <div
                          key={r.id}
                          class="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl p-3 space-y-2.5"
                        >
                          <div class="flex items-center justify-between gap-2">
                            <button
                              onClick={() => handleLogCombo(r.name, r.items, activeScale)}
                              class="flex-1 text-left min-w-0 hover:opacity-80 transition-opacity duration-150"
                            >
                              <div class="text-sm font-medium truncate">{r.name}</div>
                              <div class="text-xs text-[var(--text-secondary)] tabular-nums">
                                {r.items.length} items · {totalKcal} kcal
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecipeId(isEditing ? null : r.id);
                                setRecipeScale(1);
                              }}
                              class="px-2.5 min-h-[36px] rounded-lg bg-[var(--surface-raised)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
                            >
                              {isEditing ? 'Done' : 'Edit'}
                            </button>
                            <button
                              onClick={() => onDeleteRecipe(r.id)}
                              class="w-11 h-11 -mr-2 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors duration-150 shrink-0"
                              aria-label={`Delete recipe ${r.name}`}
                            >
                              <IconClose size={15} />
                            </button>
                          </div>
                          {isEditing && (
                            <div class="pt-2 border-t border-[var(--border)] space-y-2 text-xs">
                              <div class="flex items-center justify-between gap-2">
                                <span class="text-[var(--text-secondary)]">Scale</span>
                                <div class="flex items-center gap-1">
                                  {[0.5, 1, 1.5, 2].map((s) => (
                                    <button
                                      key={s}
                                      type="button"
                                      onClick={() => setRecipeScale(s)}
                                      class={`px-2 py-1 rounded-lg tabular-nums ${
                                        recipeScale === s
                                          ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-medium'
                                          : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      {s}×
                                    </button>
                                  ))}
                                </div>
                              </div>
                              {r.items.map((item, idx) => {
                                const f = foodsById.get(item.foodId);
                                if (!f) return null;
                                return (
                                  <div key={`${item.foodId}_${idx}`} class="flex items-center justify-between gap-2">
                                    <span class="truncate text-[var(--text-primary)]">{f.name}</span>
                                    <div class="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!onUpdateRecipe) return;
                                          const nextQty = Math.round((item.quantity - 0.5) * 10) / 10;
                                          const nextItems =
                                            nextQty <= 0
                                              ? r.items.filter((_, j) => j !== idx)
                                              : r.items.map((it, j) => (j === idx ? { ...it, quantity: nextQty } : it));
                                          if (nextItems.length === 0) onDeleteRecipe(r.id);
                                          else onUpdateRecipe({ ...r, items: nextItems });
                                        }}
                                        class="w-7 h-7 rounded bg-[var(--surface-raised)] text-[var(--text-secondary)]"
                                        aria-label={`Decrease ${f.name}`}
                                      >
                                        −
                                      </button>
                                      <span class="w-8 text-center tabular-nums">{item.quantity}×</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!onUpdateRecipe) return;
                                          onUpdateRecipe({
                                            ...r,
                                            items: r.items.map((it, j) =>
                                              j === idx ? { ...it, quantity: Math.round((it.quantity + 0.5) * 10) / 10 } : it
                                            )
                                          });
                                        }}
                                        class="w-7 h-7 rounded bg-[var(--surface-raised)] text-[var(--text-secondary)]"
                                        aria-label={`Increase ${f.name}`}
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}

            {tab === 'quick' && (
              <form onSubmit={handleQuickAddSubmit} class="p-4 pb-8 flex-1 overflow-y-auto space-y-3">
                <div>
                  <label class="text-xs text-[var(--text-secondary)] block mb-1">
                    Add with words <span class="text-[var(--text-muted)]">(auto-fills kcal, P, F, C)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={qaWords}
                    onInput={(e) => handleQaWordsInput((e.target as HTMLTextAreaElement).value)}
                    placeholder="e.g. 165 calories, 31 g of protein, 3.6–4 g of fat, and 0 g of carbs"
                    class="w-full bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] resize-none"
                  />
                </div>
                <div>
                  <label class="text-xs text-[var(--text-secondary)] block mb-1">Meal / food name</label>
                  <input
                    type="text"
                    value={qaName}
                    onInput={(e) => {
                      const v = (e.target as HTMLInputElement).value;
                      setQaName(v);
                      setQaNameManual(v.trim().length > 0);
                    }}
                    placeholder="Label (e.g., Chicken Breast, Home Dinner)"
                    class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm"
                  />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="text-xs text-[var(--text-secondary)] block mb-1">Calories (kcal)</label>
                    <input
                      type="number"
                      step="1"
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
                      step="0.1"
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
                      step="0.1"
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
                      step="0.1"
                      placeholder="0"
                      value={qaC}
                      onInput={(e) => setQaC((e.target as HTMLInputElement).value)}
                      class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <Switch
                  checked={saveToLibrary}
                  onChange={setSaveToLibrary}
                  label="Save to My Foods"
                />
                {saveToLibrary && (
                  <div class="grid grid-cols-3 gap-2">
                    <div class="col-span-2">
                      <label class="text-[11px] text-[var(--text-muted)] block mb-1">Serving label</label>
                      <input
                        type="text"
                        value={qaUnit}
                        onInput={(e) => setQaUnit((e.target as HTMLInputElement).value)}
                        placeholder="1 serving"
                        class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label class="text-[11px] text-[var(--text-muted)] block mb-1">Grams</label>
                      <input
                        type="number"
                        min="1"
                        value={qaGramsPerUnit}
                        onInput={(e) => setQaGramsPerUnit((e.target as HTMLInputElement).value)}
                        placeholder="100"
                        class="w-full h-10 bg-[var(--surface)] border border-[var(--border)] rounded-[10px] px-2.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                )}
                {qaError && (
                  <div class="text-xs text-[var(--danger)]">{qaError}</div>
                )}
                {(() => {
                  const hasAnyMacro =
                    Number(qaKcal) > 0 || Number(qaP) > 0 || Number(qaF) > 0 || Number(qaC) > 0;
                  return (
                    <button
                      type="submit"
                      disabled={!hasAnyMacro}
                      class={`w-full h-11 rounded-[10px] font-medium text-sm transition-colors duration-150 ${
                        !hasAnyMacro
                          ? 'bg-[var(--surface-raised)] text-[var(--text-muted)] border border-[var(--border)] cursor-not-allowed'
                          : 'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90'
                      }`}
                    >
                      {saveToLibrary && qaName.trim() ? 'Save & add to log' : 'Add to log'}
                    </button>
                  );
                })()}
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
