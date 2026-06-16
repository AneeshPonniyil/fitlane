"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { computePlan, type ClientStats } from "@/lib/formula";
import { generatePlan } from "@/lib/ai/generatePlan";
import type { DietPreference, GeneratedPlan } from "@/lib/ai/schema";

const FREE_CLIENT_LIMIT = 3;

function firstOfMonth(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

// Builds + saves a draft plan for a client (formula -> AI -> validate -> save).
async function buildDraftFor(clientId: string) {
  const supabase = createClient();
  const { data: client, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", clientId)
    .single();
  if (error || !client) throw new Error("Client not found or not yours");

  const stats: ClientStats = {
    gender: client.gender,
    age: client.age,
    height_cm: Number(client.height_cm),
    weight_kg: Number(client.weight_kg),
    goal: client.goal,
    activity_level: client.activity_level,
  };
  const formula = computePlan(stats);
  const { plan, source } = await generatePlan({
    stats,
    diet_preference: client.diet_preference as DietPreference,
    medical_notes: client.medical_notes,
    formula,
  });

  const { data: inserted, error: insErr } = await supabase
    .from("plans")
    .insert({
      client_id: clientId,
      month: firstOfMonth(),
      status: "draft",
      generated_by: source === "ai" ? "ai" : "manual",
      calories: formula.calories,
      protein_g: formula.protein_g,
      carbs_g: formula.carbs_g,
      fat_g: formula.fat_g,
      workout_json: plan.workout,
      diet_json: plan.diet,
      progression_note: plan.weekly_progression,
    })
    .select("id")
    .single();
  if (insErr) throw insErr;
  return inserted.id as string;
}

export async function createClientAndPlan(formData: FormData) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // enforce the free-tier client cap (SPEC §7)
  const { data: profile } = await supabase
    .from("trainers")
    .select("plan_tier")
    .eq("id", user.id)
    .single();
  const { count } = await supabase
    .from("clients")
    .select("id", { count: "exact", head: true })
    .neq("status", "archived");
  if (profile?.plan_tier === "free" && (count ?? 0) >= FREE_CLIENT_LIMIT) {
    redirect("/dashboard?error=" + encodeURIComponent("Free plan is limited to 3 clients. Upgrade to Pro for unlimited."));
  }

  const { data: client, error } = await supabase
    .from("clients")
    .insert({
      trainer_id: user.id,
      name: String(formData.get("name")),
      phone: String(formData.get("phone") || ""),
      gender: String(formData.get("gender")),
      age: Number(formData.get("age")),
      height_cm: Number(formData.get("height_cm")),
      weight_kg: Number(formData.get("weight_kg")),
      goal: String(formData.get("goal")),
      diet_preference: String(formData.get("diet_preference")),
      activity_level: String(formData.get("activity_level")),
      medical_notes: String(formData.get("medical_notes") || ""),
    })
    .select("id")
    .single();
  if (error || !client) {
    redirect("/clients/new?error=" + encodeURIComponent(error?.message || "Could not save client"));
  }

  // also seed a first weight log so the progress chart isn't empty
  await supabase.from("progress_logs").insert({
    client_id: client.id,
    weight_kg: Number(formData.get("weight_kg")),
    notes: "Initial intake weight",
  });

  await buildDraftFor(client.id);
  revalidatePath("/dashboard");
  redirect(`/clients/${client.id}`);
}

export async function regeneratePlan(clientId: string) {
  // delete existing draft(s) for this month, rebuild
  const supabase = createClient();
  await supabase
    .from("plans")
    .delete()
    .eq("client_id", clientId)
    .eq("status", "draft")
    .eq("month", firstOfMonth());
  await buildDraftFor(clientId);
  revalidatePath(`/clients/${clientId}`);
}

export async function savePlan(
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
) {
  const supabase = createClient();
  const { error } = await supabase
    .from("plans")
    .update(data)
    .eq("id", planId);
  if (error) throw error;
  revalidatePath(`/clients/${clientId}`);
}

export async function publishPlan(planId: string, clientId: string) {
  const supabase = createClient();
  const { error } = await supabase
    .from("plans")
    .update({ status: "active", published_at: new Date().toISOString() })
    .eq("id", planId);
  if (error) throw error;
  revalidatePath(`/clients/${clientId}`);
}
