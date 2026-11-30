import type {
  AppSettings,
  BackupPayload,
  DayMeta,
  FoodItem,
  LogEntry,
  PlanConfig,
  SavedRecipe,
  UserProfile,
  WeightEntry
} from '../types';

const DB_NAME = 'openmycaltracker_db';
const DB_VERSION = 1;

const STORES = {
  LOGS: 'logs',
  DAY_META: 'day_meta',
  WEIGHTS: 'weights',
  CUSTOM_FOODS: 'custom_foods',
  RECIPES: 'recipes',
  KV: 'kv'
} as const;

export const DEFAULT_PROFILE: UserProfile = {
  sex: 'male',
  age: 26,
  heightCm: 173,
  activityLevel: 'moderate',
  trainingExperience: 'intermediate',
  workoutType: 'strength',
  dietaryPreference: 'non_veg'
};

export const DEFAULT_PLAN: PlanConfig = {
  goalType: 'lose',
  goalWeightKg: 68.0,
  rateKgPerWeek: -0.35,
  style: 'coached',
  diet: 'balanced',
  proteinLevel: 'moderate',
  calorieFloor: 1200,
  targetCalories: 1850,
  targetProtein: 115,
  targetFat: 55,
  targetCarbs: 224,
  estimatedExpenditure: 2536,
  expenditureConfidenceRange: 250,
  carbCycling: true,
  profile: DEFAULT_PROFILE
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.LOGS)) {
        const logs = db.createObjectStore(STORES.LOGS, { keyPath: 'id' });
        logs.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.DAY_META)) {
        db.createObjectStore(STORES.DAY_META, { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains(STORES.WEIGHTS)) {
        db.createObjectStore(STORES.WEIGHTS, { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains(STORES.CUSTOM_FOODS)) {
        db.createObjectStore(STORES.CUSTOM_FOODS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.RECIPES)) {
        db.createObjectStore(STORES.RECIPES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.KV)) {
        db.createObjectStore(STORES.KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txGetAll<T>(storeName: string): Promise<T[]> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result as T[]);
        req.onerror = () => reject(req.error);
      })
  );
}

function txPut<T>(storeName: string, value: T, key?: IDBValidKey): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        if (key !== undefined) store.put(value, key);
        else store.put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function txDelete(storeName: string, key: IDBValidKey): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function txGetKv<T>(key: string): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORES.KV, 'readonly');
        const req = tx.objectStore(STORES.KV).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export const db = {
  getAllLogs: () => txGetAll<LogEntry>(STORES.LOGS),
  putLog: (entry: LogEntry) => txPut(STORES.LOGS, entry),
  deleteLog: (id: string) => txDelete(STORES.LOGS, id),

  getAllDayMeta: () => txGetAll<DayMeta>(STORES.DAY_META),
  putDayMeta: (meta: DayMeta) => txPut(STORES.DAY_META, meta),

  getAllWeights: () => txGetAll<WeightEntry>(STORES.WEIGHTS),
  putWeight: (entry: WeightEntry) => txPut(STORES.WEIGHTS, entry),
  deleteWeight: (date: string) => txDelete(STORES.WEIGHTS, date),

  getAllCustomFoods: () => txGetAll<FoodItem>(STORES.CUSTOM_FOODS),
  putCustomFood: (food: FoodItem) => txPut(STORES.CUSTOM_FOODS, food),
  deleteCustomFood: (id: string) => txDelete(STORES.CUSTOM_FOODS, id),

  getAllRecipes: () => txGetAll<SavedRecipe>(STORES.RECIPES),
  putRecipe: (recipe: SavedRecipe) => txPut(STORES.RECIPES, recipe),
  deleteRecipe: (id: string) => txDelete(STORES.RECIPES, id),

  getPlan: async (): Promise<PlanConfig> => (await txGetKv<PlanConfig>('plan')) ?? DEFAULT_PLAN,
  putPlan: (plan: PlanConfig) => txPut(STORES.KV, plan, 'plan'),

  getSettings: async (): Promise<AppSettings> => (await txGetKv<AppSettings>('settings')) ?? {},
  putSettings: (settings: AppSettings) => txPut(STORES.KV, settings, 'settings'),

  exportBackup: async (): Promise<BackupPayload> => {
    const [logs, dayMeta, weights, plan, customFoods, recipes, settings] = await Promise.all([
      db.getAllLogs(),
      db.getAllDayMeta(),
      db.getAllWeights(),
      db.getPlan(),
      db.getAllCustomFoods(),
      db.getAllRecipes(),
      db.getSettings()
    ]);
    return {
      version: 1,
      exportedAt: Date.now(),
      logs,
      dayMeta,
      weights,
      plan,
      customFoods,
      recipes,
      settings
    };
  },

  importBackup: async (payload: BackupPayload): Promise<void> => {
    const isObj = (v: unknown): v is Record<string, unknown> =>
      typeof v === 'object' && v !== null && !Array.isArray(v);
    const hasStringKey = (items: unknown, key: string): boolean =>
      items === undefined ||
      (Array.isArray(items) &&
        items.every((item) => isObj(item) && typeof item[key] === 'string' && item[key].length > 0));

    if (
      !isObj(payload) ||
      payload.version !== 1 ||
      !Array.isArray(payload.logs) ||
      !hasStringKey(payload.logs, 'id') ||
      !hasStringKey(payload.dayMeta, 'date') ||
      !hasStringKey(payload.weights, 'date') ||
      !hasStringKey(payload.customFoods, 'id') ||
      !hasStringKey(payload.recipes, 'id') ||
      (payload.plan !== undefined && !isObj(payload.plan)) ||
      (payload.settings !== undefined && !isObj(payload.settings))
    ) {
      throw new Error('Invalid backup format');
    }
    const idb = await openDb();
    const storeNames = [
      STORES.LOGS,
      STORES.DAY_META,
      STORES.WEIGHTS,
      STORES.CUSTOM_FOODS,
      STORES.RECIPES,
      STORES.KV
    ];
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(storeNames, 'readwrite');
      for (const name of storeNames) tx.objectStore(name).clear();
      for (const l of payload.logs) tx.objectStore(STORES.LOGS).put(l);
      for (const d of payload.dayMeta ?? []) tx.objectStore(STORES.DAY_META).put(d);
      for (const w of payload.weights ?? []) tx.objectStore(STORES.WEIGHTS).put(w);
      for (const f of payload.customFoods ?? []) tx.objectStore(STORES.CUSTOM_FOODS).put(f);
      for (const r of payload.recipes ?? []) tx.objectStore(STORES.RECIPES).put(r);
      tx.objectStore(STORES.KV).put(payload.plan ?? DEFAULT_PLAN, 'plan');
      tx.objectStore(STORES.KV).put(payload.settings ?? {}, 'settings');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
};
