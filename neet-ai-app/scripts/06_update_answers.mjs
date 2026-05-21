// #genai - Push correct answers from answer-key.json to Supabase and recalculate needs_review.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) throw new Error("Missing Supabase env vars");

const supabase = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const root = process.cwd();
const answerKeyPath = path.join(root, "data/answer-key.json");
const payload = JSON.parse(await readFile(answerKeyPath, "utf8"));
const answerMap = payload.answers ?? {};
const dualAnswers = payload.dual_answers ?? {};

// Fetch all questions for this paper
const { data: questions, error: fetchError } = await supabase
  .from("questions")
  .select("id,question_number,correct_option,needs_review")
  .order("question_number");

if (fetchError) throw fetchError;
if (!questions?.length) throw new Error("No questions found in Supabase");

console.log(`Found ${questions.length} questions. Updating correct_option…`);

let updated = 0;
let skipped = 0;
let flaggedDual = 0;

for (const q of questions) {
  const qNum = String(q.question_number);
  const newAnswer = (answerMap[qNum] || "").toUpperCase();
  if (!newAnswer) {
    console.warn(`  Q${qNum}: no answer in key — skipping`);
    skipped++;
    continue;
  }

  const dualList = dualAnswers[qNum];
  const isDual = Array.isArray(dualList) && dualList.length > 1;

  const updatePayload = {
    correct_option: isDual ? dualList[0] : newAnswer,
    correct_options: isDual ? dualList : null,
    needs_review: false,
    is_published: true,
  };

  const { error } = await supabase
    .from("questions")
    .update(updatePayload)
    .eq("id", q.id);

  if (error) {
    console.error(`  Q${qNum}: update error — ${error.message}`);
  } else {
    if (isDual) {
      console.log(`  Q${qNum}: correct_options=[${dualList.join(", ")}] (both count as correct)`);
      flaggedDual++;
    } else if (q.correct_option !== newAnswer) {
      console.log(`  Q${qNum}: ${q.correct_option} → ${newAnswer}`);
    }
    updated++;
  }
}

console.log(`\nDone. Updated: ${updated}, Skipped: ${skipped}, Dual-flagged: ${flaggedDual}`);
