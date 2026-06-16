"use client";
import { useState, useTransition } from "react";
import type { GeneratedPlan } from "@/lib/ai/schema";

type PlanData = {
  id: string;
  status: "draft" | "active";
  generated_by: "ai" | "manual";
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  workout_json: GeneratedPlan["workout"];
  diet_json: GeneratedPlan["diet"];
  progression_note: string;
};

export default function PlanEditor({
  plan,
  clientId,
  shareUrl,
  onSave,
  onPublish,
  onRegenerate,
}: {
  plan: PlanData;
  clientId: string;
  shareUrl: string;
  onSave: (
    planId: string,
    clientId: string,
    data: {
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      workout_json: GeneratedPlan["workout"];
      diet_json: GeneratedPlan["diet"];
      progression_note: string;
    }
  ) => Promise<void>;
  onPublish: (planId: string, clientId: string) => Promise<void>;
  onRegenerate: (clientId: string) => Promise<void>;
}) {
  const [macros, setMacros] = useState({
    calories: plan.calories,
    protein_g: plan.protein_g,
    carbs_g: plan.carbs_g,
    fat_g: plan.fat_g,
  });
  const [workout, setWorkout] = useState(plan.workout_json ?? []);
  const [diet, setDiet] = useState(plan.diet_json ?? []);
  const [note, setNote] = useState(plan.progression_note ?? "");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const dietTotal = diet.reduce((s, m) => s + (Number(m.meal_kcal) || 0), 0);

  const save = () =>
    start(async () => {
      await onSave(plan.id, clientId, {
        ...macros,
        workout_json: workout,
        diet_json: diet,
        progression_note: note,
      });
      setMsg("Draft saved.");
    });

  const publish = () =>
    start(async () => {
      await onSave(plan.id, clientId, {
        ...macros,
        workout_json: workout,
        diet_json: diet,
        progression_note: note,
      });
      await onPublish(plan.id, clientId);
      setMsg("Published — the client can now see this plan.");
    });

  const regenerate = () =>
    start(async () => {
      await onRegenerate(clientId);
      setMsg("Regenerated — reloading…");
      location.reload();
    });

  const updateExercise = (di: number, ei: number, field: string, val: string) => {
    setWorkout((w) => {
      const copy = structuredClone(w);
      (copy[di].exercises[ei] as any)[field] = field === "sets" ? Number(val) : val;
      return copy;
    });
  };
  const updateItem = (mi: number, ii: number, field: string, val: string) => {
    setDiet((d) => {
      const copy = structuredClone(d);
      (copy[mi].items[ii] as any)[field] = field === "kcal" ? Number(val) : val;
      copy[mi].meal_kcal = copy[mi].items.reduce(
        (s: number, it: any) => s + (Number(it.kcal) || 0),
        0
      );
      return copy;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`badge ${
            plan.status === "active" ? "bg-lime/20 text-lime" : "bg-amber-400/15 text-amber-300"
          }`}
        >
          {plan.status}
        </span>
        <span className="badge bg-white/10 text-white/60">
          {plan.generated_by === "ai" ? "AI draft" : "template"}
        </span>
        {msg && <span className="text-sm text-lime">{msg}</span>}
      </div>

      {/* macros */}
      <div className="card">
        <h3 className="mb-3 font-semibold">Daily targets (editable)</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["calories", "protein_g", "carbs_g", "fat_g"] as const).map((k) => (
            <div key={k}>
              <label className="label">{k.replace("_g", " (g)").replace("calories", "kcal")}</label>
              <input
                className="input"
                type="number"
                value={macros[k]}
                onChange={(e) => setMacros((m) => ({ ...m, [k]: Number(e.target.value) }))}
              />
            </div>
          ))}
        </div>
      </div>

      {/* workout */}
      <div className="card">
        <h3 className="mb-3 font-semibold">Workout</h3>
        <div className="space-y-4">
          {workout.map((day, di) => (
            <div key={di} className="rounded-lg border border-white/10 p-3">
              <p className="font-medium text-lime">{day.day_label}</p>
              <p className="mb-2 text-xs text-white/50">{day.focus}</p>
              <div className="space-y-2">
                {day.exercises.map((ex, ei) => (
                  <div key={ei} className="grid grid-cols-12 gap-2 text-sm">
                    <input
                      className="input col-span-5"
                      value={ex.name}
                      onChange={(e) => updateExercise(di, ei, "name", e.target.value)}
                    />
                    <input
                      className="input col-span-1"
                      type="number"
                      value={ex.sets}
                      onChange={(e) => updateExercise(di, ei, "sets", e.target.value)}
                    />
                    <input
                      className="input col-span-2"
                      value={ex.reps}
                      onChange={(e) => updateExercise(di, ei, "reps", e.target.value)}
                    />
                    <input
                      className="input col-span-4"
                      value={ex.notes ?? ""}
                      placeholder="notes"
                      onChange={(e) => updateExercise(di, ei, "notes", e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* diet */}
      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Diet</h3>
          <span className="text-sm text-white/50">
            Total: {dietTotal} kcal{" "}
            <span
              className={
                Math.abs(dietTotal - macros.calories) <= 0.1 * macros.calories
                  ? "text-lime"
                  : "text-amber-300"
              }
            >
              (target {macros.calories})
            </span>
          </span>
        </div>
        <div className="space-y-4">
          {diet.map((meal, mi) => (
            <div key={mi} className="rounded-lg border border-white/10 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-medium text-lime">{meal.meal}</p>
                <span className="text-xs text-white/50">{meal.meal_kcal} kcal</span>
              </div>
              <div className="space-y-2">
                {meal.items.map((it, ii) => (
                  <div key={ii} className="grid grid-cols-12 gap-2 text-sm">
                    <input
                      className="input col-span-5"
                      value={it.food}
                      onChange={(e) => updateItem(mi, ii, "food", e.target.value)}
                    />
                    <input
                      className="input col-span-5"
                      value={it.qty}
                      onChange={(e) => updateItem(mi, ii, "qty", e.target.value)}
                    />
                    <input
                      className="input col-span-2"
                      type="number"
                      value={it.kcal}
                      onChange={(e) => updateItem(mi, ii, "kcal", e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* progression */}
      <div className="card">
        <label className="label">Weekly progression note</label>
        <textarea
          className="input"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {/* actions */}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-ghost" onClick={regenerate} disabled={pending}>
          Regenerate
        </button>
        <button className="btn btn-ghost" onClick={save} disabled={pending}>
          Save draft
        </button>
        <button className="btn btn-lime" onClick={publish} disabled={pending}>
          Publish to client
        </button>
      </div>

      {plan.status === "active" && (
        <div className="card">
          <label className="label">Share link (read-only, no login)</label>
          <div className="flex gap-2">
            <input className="input" readOnly value={shareUrl} />
            <button
              className="btn btn-ghost"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                setMsg("Link copied.");
              }}
            >
              Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
