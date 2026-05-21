// #genai - Return the signed-in user's profile (is_admin) via server-side auth.
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { supabaseService } from "@/lib/supabase";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  let { data: profile } = await supabaseService
    .from("profiles")
    .select("id, email, is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const { data: created, error: insertError } = await supabaseService
      .from("profiles")
      .insert({ id: user.id, email: user.email ?? "", is_admin: false })
      .select("id, email, is_admin")
      .single();
    if (insertError) {
      return Response.json({ error: insertError.message }, { status: 500 });
    }
    profile = created;
  }

  return Response.json({ profile });
}
