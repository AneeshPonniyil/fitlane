// JSON schema (as TS types) the model must return, plus a runtime validator.
export type DietPreference = "vegetarian" | "non_veg" | "eggetarian" | "jain";

export interface Exercise {
  name: string;
  sets: number;
  reps: string;
  rest_sec: number;
  notes?: string;
}
export interface WorkoutDay {
  day_label: string;
  focus: string;
  exercises: Exercise[];
}
export interface DietItem {
  food: string;
  qty: string;
  kcal: number;
}
export interface Meal {
  meal: string;
  items: DietItem[];
  meal_kcal: number;
}
export interface GeneratedPlan {
  workout: WorkoutDay[];
  diet: Meal[];
  weekly_progression: string;
}

export function stripCodeFences(raw: string): string {
  return raw
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

export function parseJsonSafely(s: string): unknown | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export function matchesSchema(j: unknown): j is GeneratedPlan {
  if (!j || typeof j !== "object") return false;
  const p = j as Record<string, unknown>;
  if (!Array.isArray(p.workout) || p.workout.length === 0) return false;
  if (!Array.isArray(p.diet) || p.diet.length === 0) return false;
  if (typeof p.weekly_progression !== "string") return false;

  for (const d of p.workout as WorkoutDay[]) {
    if (!d || typeof d.day_label !== "string") return false;
    if (!Array.isArray(d.exercises)) return false;
    for (const e of d.exercises) {
      if (typeof e.name !== "string" || typeof e.sets !== "number") return false;
    }
  }
  for (const m of p.diet as Meal[]) {
    if (!m || typeof m.meal !== "string") return false;
    if (!Array.isArray(m.items)) return false;
    if (typeof m.meal_kcal !== "number") return false;
    for (const it of m.items) {
      if (typeof it.food !== "string" || typeof it.kcal !== "number") return false;
    }
  }
  return true;
}

export function dietTotalKcal(diet: Meal[]): number {
  return diet.reduce((sum, m) => sum + (Number(m.meal_kcal) || 0), 0);
}
