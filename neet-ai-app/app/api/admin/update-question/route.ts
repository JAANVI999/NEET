// #genai - PATCH question fields (has_visual, needs_review, correct_option) and DELETE images.
import { NextRequest, NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase";

const BUCKET = "question-images";

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { questionId, updates } = body as {
    questionId: string;
    updates: Partial<{
      has_visual: boolean;
      needs_review: boolean;
      correct_option: string;
      is_published: boolean;
    }>;
  };

  if (!questionId || !updates || Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Missing questionId or updates" }, { status: 400 });
  }

  const { error } = await supabaseService
    .from("questions")
    .update(updates)
    .eq("id", questionId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const questionId = searchParams.get("questionId");
  const questionNumber = searchParams.get("questionNumber");
  const imageType = searchParams.get("imageType") ?? "question"; // "question" | "options"

  if (!questionId || !questionNumber) {
    return NextResponse.json({ error: "Missing questionId or questionNumber" }, { status: 400 });
  }

  const suffix = imageType === "options" ? "-options" : "";
  const filePaths = [
    `q${questionNumber}${suffix}.png`,
    `q${questionNumber}${suffix}.jpg`,
    `q${questionNumber}${suffix}.jpeg`,
    `q${questionNumber}${suffix}.webp`,
  ];

  // Remove from storage (best-effort)
  await supabaseService.storage.from(BUCKET).remove(filePaths);

  const updateField = imageType === "options" ? "options_image_url" : "question_image_url";
  const { error: dbError } = await supabaseService
    .from("questions")
    .update({ [updateField]: null })
    .eq("id", questionId);

  if (dbError) {
    // options_image_url may not exist — try question_image_url
    if (imageType === "options" && dbError.message.includes("does not exist")) {
      await supabaseService
        .from("questions")
        .update({ question_image_url: null })
        .eq("id", questionId);
      return NextResponse.json({ ok: true, note: "options_image_url column missing, cleared question_image_url" });
    }
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
