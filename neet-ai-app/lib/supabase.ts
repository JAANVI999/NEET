// #genai - Supabase clients for browser and server usage.
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !anonKey) {
  // This guards local startup with a clear message.
  // eslint-disable-next-line no-console
  console.warn("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export const supabaseBrowser = createClient(supabaseUrl, anonKey);

export const supabaseService = createClient(supabaseUrl, serviceRole || anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
