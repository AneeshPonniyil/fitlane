// ============================================================================
// Stage 2 — AI plan generation (SPEC §1 + Appendix A).
// SERVER ONLY. The ANTHROPIC_API_KEY never reaches the browser.
// Validates output (valid JSON, schema, calories within +-10%, no banned foods)
// before returning; retries once, then falls back to a preference-safe template.
// ============================================================================
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ClientStats } from "../formula";
import type { FormulaResult } from "../formula";
import type { DietPreference, GeneratedPlan } from "./schema";
import {
  stripCodeFences,
  parseJsonSafely,
  matchesSchema,
  dietTotalKcal,
} from "./schema";
import { BANNED, containsBanned, staticTemplate } from "./fallback";

const SYSTEM = `You are a certified strength & conditioning and nutrition coach generating a
one-month STARTER plan that a human trainer will review and edit before use.

HARD RULES:
1. Respect the provided calorie and macro targets exactly. Do NOT recalculate them.
   The day's meals must sum to within 10% of the calorie target.
2. Build the diet ONLY from foods allowed by diet_preference:
   - vegetarian : no meat, no fish, no egg. Dairy allowed (milk, paneer, curd, ghee).
   - non_veg    : anything allowed, including chicken, fish, egg, meat.
   - eggetarian : vegetarian + egg allowed; NO meat, NO fish.
   - jain       : strict vegetarian AND no onion, garlic, potato, or any root
                  vegetable (no carrot, radish, beetroot, ginger, sweet potato).
                  Use paneer, dal, legumes, grains, leafy & above-ground veg,
                  fruits, nuts, dairy. Prefer meals finished before sunset.
3. Tailor workout intensity and impact to age, and volume bias to gender, per the
   age/gender notes provided.
4. If medical notes are present, avoid contraindicated movements and foods and add
   a short caution in the relevant exercise/meal "notes" field.
5. Use simple, affordable Indian foods.
6. Output ONLY valid JSON matching the schema. No markdown, no code fences, no prose.`;

function buildUserMessage(
  s: ClientStats & { diet_preference: DietPreference; medical_notes?: string | null },
  f: FormulaResult
): string {
  return `Client: ${s.gender}, ${s.age}y, ${s.height_cm} cm, ${s.weight_kg} kg
Goal: ${s.goal}
Activity: ${s.activity_level}
Diet preference: ${s.diet_preference}
Daily targets: ${f.calories} kcal | protein ${f.protein_g} g | carbs ${f.carbs_g} g | fat ${f.fat_g} g
Workout: ${f.days_per_week} days/week, split = ${f.split}
Age/gender notes: ${f.age_gender_modifier_text}
Medical notes / injuries / allergies: ${s.medical_notes?.trim() || "none"}

Return JSON only, matching this schema exactly:
{
  "workout": [{ "day_label": "Day 1 - Push", "focus": "...", "exercises": [{ "name": "...", "sets": 3, "reps": "8-12", "rest_sec": 90, "notes": "..." }] }],
  "diet": [{ "meal": "Breakfast", "items": [{ "food": "...", "qty": "...", "kcal": 320 }], "meal_kcal": 425 }],
  "weekly_progression": "..."
}`;
}

export interface GenerateInput {
  stats: ClientStats;
  diet_preference: DietPreference;
  medical_notes?: string | null;
  formula: FormulaResult;
}

export interface GenerateResult {
  plan: GeneratedPlan;
  source: "ai" | "fallback";
  attempts: number;
}

export async function generatePlan(input: GenerateInput): Promise<GenerateResult> {
  const { stats, diet_preference, medical_notes, formula } = input;
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    return {
      plan: staticTemplate(diet_preference, formula.calories, formula.split),
      source: "fallback",
      attempts: 0,
    };
  }

  const client = new Anthropic({ apiKey });
  const user = buildUserMessage({ ...stats, diet_preference, medical_notes }, formula);

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await client.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        temperature: 0.4, // low temp keeps output structured (Appendix A)
        system: SYSTEM,
        messages: [{ role: "user", content: user }],
      });
      const raw = res.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("");

      const json = parseJsonSafely(stripCodeFences(raw));
      if (!json || !matchesSchema(json)) continue;

      // calorie sanity: meals sum within 10% of target
      const total = dietTotalKcal(json.diet);
      if (Math.abs(total - formula.calories) > 0.1 * formula.calories) continue;

      // the critical guard: no foods banned for this preference
      if (containsBanned(json.diet, BANNED[diet_preference])) continue;

      return { plan: json, source: "ai", attempts: attempt };
    } catch (err) {
      console.error(`[generatePlan] attempt ${attempt} failed:`, err);
      // fall through to retry / fallback
    }
  }

  // never blank: preference-safe static fallback
  console.warn("[generatePlan] falling back to static template");
  return {
    plan: staticTemplate(diet_preference, formula.calories, formula.split),
    source: "fallback",
    attempts: 2,
  };
}
