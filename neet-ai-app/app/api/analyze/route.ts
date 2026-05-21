// #genai - API route to produce Gemini analysis from attempt.
import { generateAttemptAnalysis } from "@/lib/gemini";
import { normalizeAnalysisOutput } from "@/lib/analysis";
import { getPublishedQuestionsServer } from "@/lib/questions";
import type { AttemptState } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { attempt: AttemptState };
    if (!body.attempt) {
      return new Response(JSON.stringify({ error: "Missing attempt payload" }), { status: 400 });
    }
    const questions = await getPublishedQuestionsServer();
    const rawAnalysis = await generateAttemptAnalysis({ attempt: body.attempt, questions });
    const analysis = normalizeAnalysisOutput(rawAnalysis);
    const payload = JSON.stringify({ analysis });
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(payload));
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: `Analysis request failed: ${(error as Error).message}` }),
      { status: 500 }
    );
  }
}
