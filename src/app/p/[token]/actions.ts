"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

// Public progress logging, scoped strictly to one client via access_token.
// Uses the admin client (the client isn't authenticated) but only ever touches
// the single row that matches the token — never anything else.
export async function logProgress(token: string, formData: FormData) {
  const weight = Number(formData.get("weight_kg"));
  const notes = String(formData.get("notes") || "");
  if (!weight || weight <= 0) return { ok: false, error: "Enter a valid weight." };

  const admin = createAdminClient();
  const { data: client } = await admin
    .from("clients")
    .select("id")
    .eq("access_token", token)
    .maybeSingle();
  if (!client) return { ok: false, error: "Invalid link." };

  const { error } = await admin.from("progress_logs").insert({
    client_id: client.id,
    weight_kg: weight,
    notes,
  });
  if (error) return { ok: false, error: error.message };

  // mirror latest weight onto the client row (SPEC §2 key relationships)
  await admin.from("clients").update({ weight_kg: weight }).eq("id", client.id);

  revalidatePath(`/p/${token}`);
  return { ok: true };
}
