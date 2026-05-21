// #genai - API route: upload a question diagram to Supabase Storage and link it to the question.
import { NextRequest, NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase";

const BUCKET = "question-images";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const questionId = formData.get("questionId") as string | null;
  const questionNumber = formData.get("questionNumber") as string | null;
  const imageType = (formData.get("imageType") as string | null) ?? "question"; // "question" | "options"

  if (!file || !questionId || !questionNumber) {
    return NextResponse.json({ error: "Missing file, questionId, or questionNumber" }, { status: 400 });
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
  const prefix = imageType === "options" ? "q" : "q";
  const suffix = imageType === "options" ? "-options" : "";
  const fileName = `${prefix}${questionNumber}${suffix}.${ext}`;

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // Ensure bucket exists
  const { data: buckets } = await supabaseService.storage.listBuckets();
  const bucketExists = buckets?.some((b) => b.name === BUCKET);
  if (!bucketExists) {
    await supabaseService.storage.createBucket(BUCKET, { public: true });
  }

  // Upload (upsert overwrites previous version)
  const { error: uploadError } = await supabaseService.storage
    .from(BUCKET)
    .upload(fileName, buffer, { upsert: true, contentType: file.type || "image/png" });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: urlData } = supabaseService.storage.from(BUCKET).getPublicUrl(fileName);
  const publicUrl = urlData.publicUrl;

  // Update the question row
  const updateField = imageType === "options" ? "options_image_url" : "question_image_url";
  const extraFields =
    imageType === "options" ? { options_display_mode: "numbered" as const } : {};
  const { error: dbError } = await supabaseService
    .from("questions")
    .update({ [updateField]: publicUrl, ...extraFields })
    .eq("id", questionId);

  if (dbError) {
    // options_image_url column may not exist yet — store in question_image_url as fallback
    if (imageType === "options" && dbError.message.includes("does not exist")) {
      await supabaseService
        .from("questions")
        .update({ question_image_url: publicUrl })
        .eq("id", questionId);
      return NextResponse.json({ publicUrl, note: "options_image_url column missing, stored in question_image_url" });
    }
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  return NextResponse.json({ publicUrl });
}
