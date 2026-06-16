import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PlanEditor from "@/components/PlanEditor";
import { savePlan, publishPlan, regeneratePlan } from "../../actions";

export default async function ClientDetail({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();

  // RLS guarantees this only returns the row if it belongs to the trainer.
  const { data: client } = await supabase
    .from("clients")
    .select("*")
    .eq("id", params.id)
    .single();
  if (!client) notFound();

  const { data: plans } = await supabase
    .from("plans")
    .select("*")
    .eq("client_id", params.id)
    .order("created_at", { ascending: false });
  const latest = plans?.[0];

  const { data: logs } = await supabase
    .from("progress_logs")
    .select("log_date, weight_kg")
    .eq("client_id", params.id)
    .order("log_date", { ascending: true });

  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const shareUrl = `${base}/p/${client.access_token}`;

  const flagMedical = client.medical_notes?.trim() || client.age >= 60;

  return (
    <main className="py-8">
      <Link href="/dashboard" className="text-sm text-white/50 hover:text-white">
        ← Back to dashboard
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{client.name}</h1>
          <p className="text-sm text-white/50">
            {client.gender} · {client.age}y · {client.height_cm} cm ·{" "}
            {client.weight_kg} kg · {String(client.goal).replace("_", " ")} ·{" "}
            {String(client.diet_preference).replace("_", "-")}
          </p>
        </div>
      </div>

      {flagMedical && (
        <p className="mt-4 rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          ⚠ Medical/age flag: review carefully.{" "}
          {client.medical_notes ? `Notes: ${client.medical_notes}` : "Client is 60+."}{" "}
          A stronger health disclaimer is shown to this client.
        </p>
      )}

      {/* progress (simple inline weight series; chart lib optional) */}
      {logs && logs.length > 0 && (
        <div className="card mt-6">
          <h3 className="mb-2 font-semibold">Weight history</h3>
          <div className="flex flex-wrap gap-3 text-sm text-white/70">
            {logs.map((l: any, i: number) => (
              <span key={i} className="rounded bg-white/5 px-2 py-1">
                {l.log_date}: {l.weight_kg} kg
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        {latest ? (
          <PlanEditor
            plan={{
              id: latest.id,
              status: latest.status,
              generated_by: latest.generated_by,
              calories: latest.calories,
              protein_g: latest.protein_g,
              carbs_g: latest.carbs_g,
              fat_g: latest.fat_g,
              workout_json: latest.workout_json ?? [],
              diet_json: latest.diet_json ?? [],
              progression_note: latest.progression_note ?? "",
            }}
            clientId={client.id}
            shareUrl={shareUrl}
            onSave={savePlan}
            onPublish={publishPlan}
            onRegenerate={regeneratePlan}
          />
        ) : (
          <div className="card">
            <p className="text-white/60">No plan yet for this client.</p>
            <form
              action={async () => {
                "use server";
                await regeneratePlan(client.id);
              }}
              className="mt-3"
            >
              <button className="btn btn-lime" type="submit">Generate plan</button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
