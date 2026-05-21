// #genai - Upload extracted questions and diagrams to Supabase.
import { createClient } from "@supabase/supabase-js";
import { access, readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) throw new Error("Missing Supabase env vars");

const supabase = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const root = process.cwd();
const questionsPath = path.join(root, "data/questions-final.json");
const answerKeyPath = path.join(root, "data/answer-key.json");
const canonicalPath = path.join(root, "data/canonical-chapters.json");
const questions = JSON.parse(await readFile(questionsPath, "utf8"));
const answerPayload = JSON.parse(await readFile(answerKeyPath, "utf8"));
const canonical = JSON.parse(await readFile(canonicalPath, "utf8"));
const answerMap = answerPayload.answers ?? {};

const paperPayload = {
  year: 2025,
  exam_name: "NEET UG",
  paper_code: "Code-45",
  total_questions: 180,
  duration_minutes: 200,
  marks_correct: 4,
  marks_incorrect: 1,
};

const { data: paperRows, error: paperError } = await supabase
  .from("papers")
  .upsert(paperPayload, { onConflict: "year,paper_code" })
  .select("id");

if (paperError) throw paperError;
const paperId = paperRows?.[0]?.id;
if (!paperId) throw new Error("Paper row not found after upsert");

const subjectMap = {
  Physics: 1,
  Chemistry: 2,
  Botany: 3,
  Zoology: 4,
};
const chapterIdByKey = new Map();

const chapterSeedRows = [];
for (const [subject, chapterNames] of Object.entries(canonical)) {
  const subjectId = subjectMap[subject];
  if (!subjectId) continue;
  for (const chapterName of chapterNames) {
    chapterSeedRows.push({ subject_id: subjectId, name: chapterName });
  }
}

const { error: chapterSeedError } = await supabase
  .from("chapters")
  .upsert(chapterSeedRows, { onConflict: "subject_id,name" });
if (chapterSeedError) throw chapterSeedError;

const { data: chapterRows, error: chapterFetchError } = await supabase
  .from("chapters")
  .select("id,subject_id,name");
if (chapterFetchError) throw chapterFetchError;
for (const chapter of chapterRows ?? []) {
  chapterIdByKey.set(`${chapter.subject_id}::${chapter.name}`, chapter.id);
}

const bucketName = "question-images";
const bucketList = await supabase.storage.listBuckets();
if (bucketList.error) throw bucketList.error;
if (!bucketList.data?.some((bucket) => bucket.name === bucketName)) {
  const createBucketResult = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 2 * 1024 * 1024,
  });
  if (createBucketResult.error) throw createBucketResult.error;
}

for (const q of questions) {
  const normalizedQuestionText = String(q.question_text ?? "").trim();
  const normalizedOptions = Array.isArray(q.options) ? q.options : [];
  if (!normalizedQuestionText || normalizedOptions.length < 2) {
    // eslint-disable-next-line no-console
    console.warn(`Skipping invalid question payload for Q${q.question_number}`);
    continue;
  }

  let publicUrl = null;
  if (q.has_visual && q.diagram_local_path) {
    const fileName = `q${q.question_number}.png`;
    const absoluteDiagramPath = path.join(root, q.diagram_local_path);
    try {
      await access(absoluteDiagramPath);
      const fileBuffer = await readFile(absoluteDiagramPath);
      const { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(fileName, fileBuffer, { upsert: true, contentType: "image/png" });
      if (uploadError) throw uploadError;
      publicUrl = supabase.storage.from(bucketName).getPublicUrl(fileName).data.publicUrl;
    } catch {
      // eslint-disable-next-line no-console
      console.warn(`Missing diagram for Q${q.question_number}; skipping image upload.`);
    }
  }

  const chapterName = q.canonical_chapter || q.chapter || "Unmapped chapter";
  const subjectId = subjectMap[q.subject] ?? 1;
  const chapterKey = `${subjectId}::${chapterName}`;
  let chapterId = chapterIdByKey.get(chapterKey) ?? null;
  if (!chapterId) {
    const { data: fallbackChapterRows, error: fallbackChapterError } = await supabase
      .from("chapters")
      .upsert({ subject_id: subjectId, name: chapterName }, { onConflict: "subject_id,name" })
      .select("id");
    if (fallbackChapterError) throw fallbackChapterError;
    chapterId = fallbackChapterRows?.[0]?.id ?? null;
    if (chapterId) {
      chapterIdByKey.set(chapterKey, chapterId);
    }
    // eslint-disable-next-line no-console
    console.warn(`Canonical chapter miss for Q${q.question_number}: ${chapterName}`);
  }

  const optionLabels = new Set((q.options ?? []).map((opt) => String(opt.label || "").toUpperCase()));
  const answerFromKey = String(answerMap[String(q.question_number)] || "").toUpperCase();
  const hasValidAnswer = optionLabels.has(answerFromKey);
  const needsReview = Boolean(q.needs_review) || !hasValidAnswer;

  const row = {
    paper_id: paperId,
    question_number: q.question_number,
    subject_id: subjectId,
    chapter_id: chapterId,
    question_text: normalizedQuestionText,
    question_image_url: publicUrl,
    options: normalizedOptions,
    correct_option: hasValidAnswer ? answerFromKey : "A",
    extraction_confidence: Number(q.confidence ?? 0.5),
    needs_review: needsReview,
    is_published: !needsReview,
    explanation: q.explanation ?? null,
    subtopic: q.subtopic ?? null,
    difficulty: q.difficulty ?? null,
    has_visual: Boolean(q.has_visual),
  };

  const { error: questionError } = await supabase
    .from("questions")
    .upsert(row, { onConflict: "paper_id,question_number" });

  if (!questionError) continue;
  if (!String(questionError.message || "").includes("Could not find")) {
    throw questionError;
  }

  const legacyRow = {
    paper_id: row.paper_id,
    question_number: row.question_number,
    subject_id: row.subject_id,
    chapter_id: row.chapter_id,
    question_text: row.question_text,
    question_image_url: row.question_image_url,
    options: row.options,
    correct_option: row.correct_option,
    extraction_confidence: row.extraction_confidence,
    needs_review: row.needs_review,
    is_published: row.is_published,
    explanation: row.explanation,
  };
  const { error: legacyQuestionError } = await supabase
    .from("questions")
    .upsert(legacyRow, { onConflict: "paper_id,question_number" });
  if (legacyQuestionError) throw legacyQuestionError;
}

// eslint-disable-next-line no-console
console.log(`Supabase seeding finished for ${questions.length} questions.`);
