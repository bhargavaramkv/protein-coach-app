// Mirrors the data repo's src/types.ts (bhargavaramkv/protein-coach). Keep in step.
export interface Macros { kcal: number; proteinG: number; carbsG: number; fatG: number; fibreG: number }
export type Confidence = "high" | "medium" | "low";
export interface LoggedItem { label: string; foodId?: string; grams: number; portionNote: string; macros: Macros; confidence: Confidence }
export interface Entry { time?: string; meal: string; said: string; ref?: string; items: LoggedItem[]; assumptions: string[] }
export interface DayLog { date: string; entries: Entry[]; notes?: string[] }
export interface WeighIn { date: string; kg: number }
export interface Targets {
  updated: string; weightKg: number; targetWeightKg: number; goal: "lose" | "maintain" | "gain";
  bmr: number; tdee: number; kcal: number;
  protein: { minG: number; targetG: number; maxG: number; referenceKg: number };
  fatG: number; carbsG: number; fibreG: number; weeksToTarget: number | null; ratePerWeekKg: number;
}
