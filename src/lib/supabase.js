import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let supabaseClient = null;

export function getSupabaseClient() {
  if (supabaseClient) {
    return supabaseClient;
  }

  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    return null;
  }

  supabaseClient = createClient(env.supabaseUrl, env.supabasePublishableKey);
  return supabaseClient;
}
