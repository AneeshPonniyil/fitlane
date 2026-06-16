import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import LogProgress from "@/components/LogProgress";

// SPEC §4: the public client link is the one deliberate exception. Served here
// via the service-role client, scoped to a single access_token, returning ONLY
// that client's ACTIVE (published) plan — never the dashboard or other clients.
export default async function PublicPlan({
  params,
}: {
  params: { token: string };
}) {
  const admin = createAdminClient();

  const { data: client } = await admin
    .from("clients")
    .select("id, name, goal, weight_kg, medical_notes, age")
    .eq("access_token", params.token)
    .maybeSingle();
  if (!client) notFound();

  const { data: plan } = await admin
    .from("plans")
    .select("calories, protein_g, carbs_g, fat_g, workout_json, diet_json, progression_note, month")
    .eq("client_id", client.id)
    .eq("status", "active") // client only ever sees active plans
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const strongDisclaimer = !!client.medical_notes?.trim() || client.age >= 60;

  return (
    <main className="mx-auto max-w-2xl px-5 pb-24 pt-8">
      <div className="text-center">
        <p className="text-xs uppercase tracking-widest text-white/40">Powered by Fitlane</p>
        <h1 className="mt-1 text-2xl font-bold">Hi {client.name} 👋</h1>
      </div>

      {!plan ? (
        <div className="card mt-6 text-center text-white/60">
          Your trainer hasn&apos;t published a plan yet. Check back soon.
        </div>
      ) : (
        <>
          <div className="card mt-6">
            <h3 className="mb-3 font-semibold">Daily targets</h3>
            <div className="grid grid-cols-4 gap-2 text-center text-sm">
              {[
                ["kcal", plan.calories],
                ["protein", plan.protein_g + "g"],
                ["carbs", plan.carbs_g + "g"],
                ["fat", plan.fat_g + "g"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-white/5 py-3">
                  <p className="text-lg font-bold text-lime">{v}</p>
                  <p className="text-xs text-white/50">{k}</p>
                </div>
              ))}
            </div>
          </div>

          <section className="mt-6">
            <h3 className="mb-2 text-lg font-semibold">Workout</h3>
            <div className="space-y-3">
              {(plan.workout_json ?? []).map((day: any, i: number) => (
                <div key={i} className="card">
                  <p className="font-medium text-lime">{day.day_label}</p>
                  <p className="mb-2 text-xs text-white/50">{day.focus}</p>
                  <ul className="space-y-1 text-sm">
                    {day.exercises.map((ex: any, j: number) => (
                      <li key={j} className="flex justify-between border-b border-white/5 py-1">
                        <span>{ex.name}</span>
                        <span className="text-white/50">
                          {ex.sets} × {ex.reps}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-2 text-lg font-semibold">Diet</h3>
            <div className="space-y-3">
              {(plan.diet_json ?? []).map((meal: any, i: number) => (
                <div key={i} className="card">
                  <div className="mb-1 flex justify-between">
                    <p className="font-medium text-lime">{meal.meal}</p>
                    <span className="text-xs text-white/50">{meal.meal_kcal} kcal</span>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {meal.items.map((it: any, j: number) => (
                      <li key={j} className="flex justify-between">
                        <span>{it.food} <span className="text-white/40">· {it.qty}</span></span>
                        <span className="text-white/50">{it.kcal}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-6">
            <h3 className="mb-2 text-lg font-semibold">Log today&apos;s weight</h3>
            <LogProgress token={params.token} />
          </section>
        </>
      )}

      {/* persistent health disclaimer (SPEC §6) */}
      <footer className="mt-10 rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-white/50">
        {strongDisclaimer && (
          <p className="mb-2 font-semibold text-amber-300">
            Important: your plan notes a medical condition or you are 60+. Please
            get medical clearance before starting.
          </p>
        )}
        This plan is a general starting guide created by your trainer, not medical
        advice. Consult your trainer or a doctor before starting, especially if you
        have any injury or health condition. Stop and seek help if you feel unwell.
      </footer>
    </main>
  );
}
