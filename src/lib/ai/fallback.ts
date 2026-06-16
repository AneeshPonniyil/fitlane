// Diet-preference banned-word lists + preference-safe static fallback plans.
// SPEC Appendix A. The fallback is itself preference-safe so even a fallback
// never breaks a dietary rule.
import type { DietPreference, GeneratedPlan } from "./schema";

export const BANNED: Record<DietPreference, string[]> = {
  vegetarian: [
    "chicken", "mutton", "beef", "pork", "fish", "prawn", "shrimp",
    "egg", "meat", "bacon", "ham", "lamb", "turkey", "crab",
  ],
  eggetarian: [
    "chicken", "mutton", "beef", "pork", "fish", "prawn", "shrimp",
    "meat", "bacon", "ham", "lamb", "turkey", "crab",
  ], // egg allowed
  jain: [
    "onion", "garlic", "potato", "carrot", "radish", "beetroot",
    "ginger", "sweet potato", "chicken", "fish", "egg", "meat", "mutton",
    "beef", "pork", "prawn", "shrimp",
  ],
  non_veg: [],
};

// substring scan over all food names + qty in the diet (SPEC Appendix A).
export function containsBanned(
  diet: GeneratedPlan["diet"],
  bannedList: string[]
): boolean {
  const text = diet
    .flatMap((m) => m.items.map((i) => `${i.food} ${i.qty}`))
    .join(" ")
    .toLowerCase();
  return bannedList.some((w) => text.includes(w));
}

// ---- Preference-safe static fallback skeletons --------------------------
// Minimal but valid. Calorie split is proportional so meal_kcal sums ~= target.
function dietFor(pref: DietPreference, calories: number): GeneratedPlan["diet"] {
  const protein =
    pref === "non_veg"
      ? { food: "Grilled chicken / fish", qty: "150 g" }
      : pref === "eggetarian"
      ? { food: "Boiled eggs + paneer", qty: "2 eggs + 80 g paneer" }
      : { food: "Paneer / dal", qty: "100 g paneer or 1 bowl dal" };

  const round = (f: number) => Math.round(calories * f);
  return [
    {
      meal: "Breakfast",
      items: [
        { food: "Oats with milk", qty: "60 g oats + 200 ml milk", kcal: round(0.18) },
        { food: "Banana", qty: "1 medium", kcal: round(0.07) },
      ],
      meal_kcal: round(0.25),
    },
    {
      meal: "Lunch",
      items: [
        { food: "Roti + sabzi", qty: "3 roti + 1 bowl veg", kcal: round(0.2) },
        { food: protein.food, qty: protein.qty, kcal: round(0.15) },
      ],
      meal_kcal: round(0.35),
    },
    {
      meal: "Snack",
      items: [
        { food: "Curd + nuts", qty: "150 g curd + handful nuts", kcal: round(0.15) },
      ],
      meal_kcal: round(0.15),
    },
    {
      meal: "Dinner",
      items: [
        { food: "Rice + dal + leafy veg", qty: "1 cup rice + 1 bowl dal", kcal: round(0.25) },
      ],
      meal_kcal: round(0.25),
    },
  ];
}

export function staticTemplate(
  pref: DietPreference,
  calories: number,
  split: string
): GeneratedPlan {
  return {
    workout: [
      {
        day_label: "Day 1 - Full body",
        focus: `Starter session (${split})`,
        exercises: [
          { name: "Goblet Squat", sets: 3, reps: "10-12", rest_sec: 90, notes: "Controlled tempo." },
          { name: "Push-up / Bench Press", sets: 3, reps: "8-12", rest_sec: 90, notes: "" },
          { name: "Seated Row", sets: 3, reps: "10-12", rest_sec: 90, notes: "" },
          { name: "Plank", sets: 3, reps: "30-45 s", rest_sec: 60, notes: "" },
        ],
      },
      {
        day_label: "Day 2 - Full body",
        focus: `Starter session (${split})`,
        exercises: [
          { name: "Romanian Deadlift", sets: 3, reps: "8-10", rest_sec: 120, notes: "Hinge at hips." },
          { name: "Overhead Press", sets: 3, reps: "8-12", rest_sec: 90, notes: "" },
          { name: "Lat Pulldown", sets: 3, reps: "10-12", rest_sec: 90, notes: "" },
          { name: "Brisk walk / cardio", sets: 1, reps: "20 min", rest_sec: 0, notes: "" },
        ],
      },
    ],
    diet: dietFor(pref, calories),
    weekly_progression:
      "Add 2.5 kg or 1 rep per lift each week once all sets hit the top of the rep range. (Auto-generated safe fallback — please review.)",
  };
}
