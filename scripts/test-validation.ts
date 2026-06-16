import { matchesSchema, dietTotalKcal } from "../src/lib/ai/schema";
import { BANNED, containsBanned, staticTemplate } from "../src/lib/ai/fallback";

let pass = 0, fail = 0;
const t = (label: string, cond: boolean) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`); cond ? pass++ : fail++;
};

const good = { workout: [{ day_label: "D1", focus: "x", exercises: [{ name: "Squat", sets: 3, reps: "8", rest_sec: 90 }] }],
  diet: [{ meal: "B", items: [{ food: "Oats", qty: "60g", kcal: 300 }], meal_kcal: 300 }], weekly_progression: "go" };
t("valid plan passes schema", matchesSchema(good));
t("missing workout fails schema", !matchesSchema({ ...good, workout: [] }));
t("non-object fails schema", !matchesSchema("nope"));

const meat = [{ meal: "L", items: [{ food: "Grilled chicken breast", qty: "150g", kcal: 250 }], meal_kcal: 250 }];
t("chicken flagged for vegetarian", containsBanned(meat as any, BANNED.vegetarian));
t("chicken NOT flagged for non_veg", !containsBanned(meat as any, BANNED.non_veg));
const egg = [{ meal: "B", items: [{ food: "Boiled egg", qty: "2", kcal: 140 }], meal_kcal: 140 }];
t("egg flagged for vegetarian", containsBanned(egg as any, BANNED.vegetarian));
t("egg NOT flagged for eggetarian", !containsBanned(egg as any, BANNED.eggetarian));
const onion = [{ meal: "L", items: [{ food: "Onion sabzi with potato", qty: "1 bowl", kcal: 200 }], meal_kcal: 200 }];
t("onion+potato flagged for jain", containsBanned(onion as any, BANNED.jain));

// fallbacks must themselves be preference-safe
(["vegetarian","non_veg","eggetarian","jain"] as const).forEach((p) => {
  const fb = staticTemplate(p, 2000, "full-body");
  t(`fallback ${p} has no banned foods`, !containsBanned(fb.diet, BANNED[p]));
  const total = dietTotalKcal(fb.diet);
  t(`fallback ${p} kcal within 10% (got ${total})`, Math.abs(total - 2000) <= 200);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
