import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** null until VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are set in .env.local */
export const supabase: SupabaseClient | null =
  url && publishableKey ? createClient(url, publishableKey) : null;

/**
 * Sign out everywhere; if Supabase can't be reached (offline, session already revoked),
 * still clear the session in this browser.
 */
export async function signOut() {
  if (!supabase) return;
  try {
    const { error } = await supabase.auth.signOut();
    if (!error) return;
  } catch {
    /* network failure */
  }
  await supabase.auth.signOut({ scope: "local" });
}
