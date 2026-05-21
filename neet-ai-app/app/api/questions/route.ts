// #genai - API route to provide published questions from server-side Supabase.
import { getPublishedQuestionsServer } from "@/lib/questions";

export async function GET() {
  try {
    const questions = await getPublishedQuestionsServer();
    return new Response(JSON.stringify({ questions }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: `Failed to load questions: ${(error as Error).message}`,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
