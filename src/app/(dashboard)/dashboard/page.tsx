import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const FREE_LIMIT = 3;

const statusStyle: Record<string, string> = {
  active: "bg-lime/20 text-lime",
  draft: "bg-amber-400/15 text-amber-300",
  none: "bg-white/10 text-white/60",
  pending: "bg-sky-400/15 text-sky-300",
};

export default async function Dashboard({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("trainers")
    .select("plan_tier")
    .eq("id", user!.id)
    .single();

  // RLS ensures these are only this trainer's clients.
  const { data: clients } = await supabase
    .from("clients")
    .select("id, name, goal, weight_kg, status, plans(status)")
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  const tier = profile?.plan_tier ?? "free";
  const count = clients?.length ?? 0;

  return (
    <main className="py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Clients</h1>
          <p className="text-sm text-white/50">
            {tier === "free" ? `${count} / ${FREE_LIMIT} clients` : `${count} clients · Pro`}
          </p>
        </div>
        <Link href="/clients/new" className="btn btn-lime">+ Add client</Link>
      </div>

      {searchParams.error && (
        <p className="mt-4 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {searchParams.error}
        </p>
      )}

      <div className="mt-6 space-y-3">
        {count === 0 && (
          <div className="card text-center text-white/50">
            No clients yet. Add your first client to auto-generate a plan.
          </div>
        )}
        {clients?.map((c: any) => {
          const planStatus =
            c.plans?.find((p: any) => p.status === "active")
              ? "active"
              : c.plans?.length
              ? "draft"
              : "none";
          return (
            <Link
              key={c.id}
              href={`/clients/${c.id}`}
              className="card flex items-center justify-between hover:border-lime/40"
            >
              <div>
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-white/50">
                  {String(c.goal).replace("_", " ")} · {c.weight_kg ?? "—"} kg
                </p>
              </div>
              <span className={`badge ${statusStyle[planStatus]}`}>
                {planStatus === "none" ? "no plan" : planStatus}
              </span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
