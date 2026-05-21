// #genai - API route to read/write exam analyses with server-side auth and service-role DB access.
import { normalizeAnalysisOutput } from "@/lib/analysis";
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { supabaseService } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const paperId = url.searchParams.get("paperId");
    if (!paperId) {
      return new Response(JSON.stringify({ error: "Missing paperId query parameter" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data, error } = await supabaseService
      .from("exam_analyses")
      .select("analysis")
      .eq("user_id", user.id)
      .eq("paper_id", paperId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ analysis: data?.analysis ? normalizeAnalysisOutput(data.analysis) : null }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: `Failed to load analysis: ${(error as Error).message}` }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      paperId?: string;
      answers?: Record<number, string>;
      timeSpent?: Record<number, number>;
      scoreCorrect?: number;
      scoreIncorrect?: number;
      scoreTotal?: number;
      analysis?: unknown;
    };

    if (!body.paperId || !body.analysis) {
      return new Response(JSON.stringify({ error: "Missing paperId or analysis payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const normalized = normalizeAnalysisOutput(body.analysis);
    const { error } = await supabaseService.from("exam_analyses").insert({
      user_id: user.id,
      paper_id: body.paperId,
      answers: body.answers ?? {},
      time_spent: body.timeSpent ?? {},
      score_correct: body.scoreCorrect ?? 0,
      score_incorrect: body.scoreIncorrect ?? 0,
      score_total: body.scoreTotal ?? 0,
      analysis: normalized,
    });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: `Failed to persist analysis: ${(error as Error).message}` }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
