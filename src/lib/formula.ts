// ============================================================================
// Stage 1 — deterministic formula engine (SPEC §1).
// No AI here. Calories/macros are computed exactly and stored on the plan so
// they never drift if the formula changes later.
// ============================================================================

export type Gender = "male" | "female" | "other";
export type Goal = "weight_loss" | "stay_fit" | "muscle_build" | "weight_gain";
export type Activity =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";

export interface ClientStats {
  gender: Gender;
  age: number;
  height_cm: number;
  weight_kg: number;
  goal: Goal;
  activity_level: Activity;
}

export interface FormulaResult {
  bmr: number;
  tdee: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  days_per_week: string; // e.g. "4-5"
  split: string;
  age_gender_modifier_text: string;
}

const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const GOAL_ADJUST: Record<Goal, number> = {
  weight_loss: -0.18,
  stay_fit: 0,
  muscle_build: 0.12,
  weight_gain: 0.15,
};

// protein g/kg range per goal (SPEC §1 table)
const PROTEIN_RANGE: Record<Goal, [number, number]> = {
  weight_loss: [1.8, 2.2],
  stay_fit: [1.6, 1.6],
  muscle_build: [2.0, 2.2],
  weight_gain: [1.6, 1.8],
};

const SPLIT: Record<Goal, { days: string; split: string }> = {
  weight_loss: { days: "4-5", split: "full-body + cardio" },
  stay_fit: { days: "3-4", split: "upper / lower" },
  muscle_build: { days: "4-6", split: "push / pull / legs (PPL)" },
  weight_gain: { days: "3-4", split: "upper / lower, low cardio" },
};

export function computeBMR(s: ClientStats): number {
  const base = 10 * s.weight_kg + 6.25 * s.height_cm - 5 * s.age;
  // 'other' uses the average of the male/female constants (+5 / -161 -> -78).
  if (s.gender === "male") return base + 5;
  if (s.gender === "female") return base - 161;
  return base - 78;
}

// Pick the protein g/kg within the goal range, biased by gender:
// female -> lower end, male -> higher end (SPEC §1 age/gender modifiers).
function proteinPerKg(goal: Goal, gender: Gender): number {
  const [lo, hi] = PROTEIN_RANGE[goal];
  if (lo === hi) return lo;
  if (gender === "female") return lo;
  if (gender === "male") return hi;
  return (lo + hi) / 2;
}

function ageGenderText(s: ClientStats): string {
  const parts: string[] = [];
  if (s.age < 30) {
    parts.push("Under 30: full volume, higher intensity allowed.");
  } else if (s.age <= 45) {
    parts.push("30-45: standard volume, add one extra rest/recovery day.");
  } else if (s.age <= 60) {
    parts.push(
      "46-60: lower impact, more warm-up, joint-friendly swaps (e.g. leg press over deep barbell squat), cap intensity."
    );
  } else {
    parts.push(
      "60+: mobility + light resistance focus, longer rest. Show a medical-clearance note to the trainer."
    );
  }
  if (s.gender === "female") {
    parts.push(
      "Female: slightly higher lower-body volume by default; protein at the lower end of the range; same lifts, no watering down."
    );
  } else if (s.gender === "male") {
    parts.push(
      "Male: slightly higher upper-body volume by default; protein at the higher end of the range."
    );
  }
  return parts.join(" ");
}

export function computePlan(s: ClientStats): FormulaResult {
  const bmr = computeBMR(s);
  const tdee = bmr * ACTIVITY_FACTOR[s.activity_level];
  const calories = Math.round(tdee * (1 + GOAL_ADJUST[s.goal]));

  const protein_g = Math.round(proteinPerKg(s.goal, s.gender) * s.weight_kg);
  const fat_g = Math.round((0.25 * calories) / 9);
  const carbs_g = Math.max(
    0,
    Math.round((calories - protein_g * 4 - fat_g * 9) / 4)
  );

  const { days, split } = SPLIT[s.goal];

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calories,
    protein_g,
    carbs_g,
    fat_g,
    days_per_week: days,
    split,
    age_gender_modifier_text: ageGenderText(s),
  };
}
