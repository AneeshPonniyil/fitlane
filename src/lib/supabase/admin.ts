// SERVER-ONLY admin client. Uses the service-role key, which BYPASSES RLS.
// NEVER import this into a client component. Only used for the deliberate
// public-client-link exception (SPEC §4): look up one client by access_token.
import "server-only";
import { createClient as createSb } from "@supabase/supabase-js";

export function createAdminClient() {
  return createSb(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
