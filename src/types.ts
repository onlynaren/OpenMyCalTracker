export type PrepStyle = 'home' | 'standard' | 'restaurant';

export type FoodCategory =
  | 'south_breakfast'
  | 'south_sides'
  | 'rice_meals'
  | 'pan_indian'
  | 'fast_food'
  | 'snacks_beverages'
  | 'staples_protein';

export interface FoodItem {
  id: string;
  name: string;
  aliases?: string[];
  category: FoodCategory;
  unitLabel: string;
  gramsPerUnit: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  prepScalable?: boolean;
  isCustom?: boolean;
}

export interface LogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  hour: number; // 0-23
  groupId?: string;
  groupName?: string;
  foodId: string;
  name: string;
  unitLabel: string;
  quantity: number;
  prepStyle: PrepStyle;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  createdAt: number;
}

export type DayStatus = 'normal' | 'partial' | 'fasted';
export type DayType = 'workout' | 'rest';

export interface DayMeta {
  date: string;
  status: DayStatus;
  dayType?: DayType;
  waterMl?: number;
}

export interface WeightEntry {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

export type GoalType = 'lose' | 'maintain' | 'gain';
export type ProgramStyle = 'coached' | 'manual';
export type DietStyle = 'balanced' | 'low-fat' | 'low-carb' | 'keto';
export type ProteinLevel = 'low' | 'moderate' | 'high' | 'extra-high';

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type TrainingExperience = 'beginner' | 'intermediate' | 'advanced';
export type WorkoutType = 'none' | 'strength' | 'cardio' | 'mixed';
export type DietaryPreference = 'non_veg' | 'eggetarian' | 'veg' | 'vegan';

export interface UserProfile {
  sex: Sex;
  age: number;
  heightCm: number;
  activityLevel: ActivityLevel;
  trainingExperience: TrainingExperience;
  workoutType: WorkoutType;
  dietaryPreference?: DietaryPreference;
}

export interface PlanConfig {
  goalType: GoalType;
  goalWeightKg: number;
  rateKgPerWeek: number;
  style: ProgramStyle;
  diet: DietStyle;
  proteinLevel: ProteinLevel;
  calorieFloor: 1200 | 800 | 0;
  manualCalories?: number;
  targetCalories: number;
  targetProtein: number;
  targetFat: number;
  targetCarbs: number;
  lastCheckInDate?: string;
  estimatedExpenditure: number;
  expenditureConfidenceRange: number;
  carbCycling?: boolean;
  profile?: UserProfile;
}

export interface SavedRecipeItem {
  foodId: string;
  quantity: number;
  prepStyle: PrepStyle;
}

export interface SavedRecipe {
  id: string;
  name: string;
  items: SavedRecipeItem[];
}

export type ThemeMode = 'dark' | 'light';
export type AccentColor = 'blue' | 'green' | 'orange' | 'indigo' | 'teal' | 'pink' | 'purple' | 'mint' | 'amber' | 'sage' | 'copper' | 'slate' | 'rose' | 'olive' | 'mono' | 'custom';
export type LayoutDensity = 'comfortable' | 'compact';
export type DesktopWidth = 'focused' | 'wide';

export interface AppSettings {
  lastBackupAt?: number;
  storagePersisted?: boolean;
  fastingStartAt?: number | null;
  fastingGoalHours?: number;
  themeMode?: ThemeMode;
  accentColor?: AccentColor;
  customAccentHex?: string;
  adaptiveSurfaceTint?: boolean;
  goalReactiveAccent?: boolean;
  layoutDensity?: LayoutDensity;
  desktopWidth?: DesktopWidth;
  showWeeklyChart?: boolean;
  showFastingTimer?: boolean;
  startWeightKg?: number;
  startDate?: string;
  waterGoalMl?: number;
  pinnedFoodIds?: string[];
}

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  logs: LogEntry[];
  dayMeta: DayMeta[];
  weights: WeightEntry[];
  plan: PlanConfig;
  customFoods: FoodItem[];
  recipes: SavedRecipe[];
  settings: AppSettings;
}
