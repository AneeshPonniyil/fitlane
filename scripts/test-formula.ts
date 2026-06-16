import { computeBMR, computePlan, ClientStats } from "../src/lib/formula";

let pass = 0;
let fail = 0;
function check(label: string, got: number, want: number, tol = 1) {
  const ok = Math.abs(got - want) <= tol;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${got}, want ~${want}`);
  ok ? pass++ : fail++;
}

// Worked example: 30yo male, 80kg, 180cm, moderate, muscle_build.
// BMR = 10*80 + 6.25*180 - 5*30 + 5 = 800 + 1125 - 150 + 5 = 1780
// TDEE = 1780 * 1.55 = 2759
// calories = 2759 * 1.12 = 3090
// protein = 2.2 g/kg (male, high end) * 80 = 176 g
// fat = 0.25*3090/9 = 85.8 -> 86 g
// carbs = (3090 - 176*4 - 86*9)/4 = (3090 - 704 - 774)/4 = 1612/4 = 403
const m: ClientStats = {
  gender: "male", age: 30, height_cm: 180, weight_kg: 80,
  goal: "muscle_build", activity_level: "moderate",
};
check("male BMR", computeBMR(m), 1780);
const mp = computePlan(m);
check("male TDEE", mp.tdee, 2759);
check("male calories", mp.calories, 3090, 2);
check("male protein", mp.protein_g, 176);
check("male fat", mp.fat_g, 86, 1);
check("male carbs", mp.carbs_g, 403, 2);

// Worked example: 28yo female, 60kg, 165cm, light, weight_loss.
// BMR = 10*60 + 6.25*165 - 5*28 - 161 = 600 + 1031.25 - 140 - 161 = 1330.25
// TDEE = 1330.25 * 1.375 = 1829.1
// calories = 1829.1 * 0.82 = 1499.9 -> 1500
// protein = 1.8 g/kg (female, low end of weight_loss) * 60 = 108 g
// fat = 0.25*1500/9 = 41.7 -> 42 g
// carbs = (1500 - 108*4 - 42*9)/4 = (1500 - 432 - 378)/4 = 690/4 = 172.5 -> 173
const f: ClientStats = {
  gender: "female", age: 28, height_cm: 165, weight_kg: 60,
  goal: "weight_loss", activity_level: "light",
};
check("female BMR", computeBMR(f), 1330, 1);
const fp = computePlan(f);
check("female TDEE", fp.tdee, 1829, 1);
check("female calories", fp.calories, 1500, 2);
check("female protein", fp.protein_g, 108);
check("female fat", fp.fat_g, 42, 1);
check("female carbs", fp.carbs_g, 173, 2);

// Split correctness
console.log(
  mp.split === "push / pull / legs (PPL)" ? "PASS  split muscle_build" : "FAIL  split"
);
console.log(
  fp.split === "full-body + cardio" ? "PASS  split weight_loss" : "FAIL  split"
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
