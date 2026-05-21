// #genai - Report potentially incorrect questions for later curation.
import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { questionId?: string; reason?: string };
    if (!body.questionId) {
      return NextResponse.json({ error: "Missing questionId" }, { status: 400 });
    }

    const reason = body.reason?.trim() || "User flagged this question for review";
    const { error } = await supabaseService.from("question_reports").insert({
      question_id: body.questionId,
      report_reason: reason,
    });

    if (error) {
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: `Unable to submit report: ${(error as Error).message}` },
      { status: 500 }
    );
  }
}
