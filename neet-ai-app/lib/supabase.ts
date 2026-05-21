// #genai - Supabase clients for browser, server, and middleware usage.
import { createClient } from "@supabase/supabase-js";
import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !anonKey) {
  // eslint-disable-next-line no-console
  console.warn("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

// Browser client with auth session persistence (cookie-based via @supabase/ssr)
export function createSupabaseBrowserClient() {
  return createBrowserClient(supabaseUrl, anonKey);
}

// Singleton for legacy non-auth reads (questions, papers, etc.)
export const supabaseBrowser = createClient(supabaseUrl, anonKey);

// Service-role client for server-side privileged operations
export const supabaseService = createClient(supabaseUrl, serviceRole || anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
