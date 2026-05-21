// #genai - Load published questions from Supabase with fallback data.
import { supabaseBrowser, supabaseService } from "@/lib/supabase";
import { normalizeQuestionImageBucket } from "@/lib/questionDisplay";
import type { QuestionRecord } from "@/lib/types";

const SUBJECT_FALLBACK: Record<number, string> = {
  1: "Physics",
  2: "Chemistry",
  3: "Botany",
  4: "Zoology",
};

const fallbackQuestions: QuestionRecord[] = [
  {
    id: "fallback-1",
    question_number: 1,
    subject_id: 1,
    chapter_id: 1,
    chapter_name: "Units and Dimensions",
    question_text: "If velocity is doubled and mass is halved, momentum becomes:",
    question_image_url: null,
    explanation: "Momentum p = mv. Doubling v and halving m keeps the product unchanged.",
    subtopic: "Linear momentum",
    difficulty: "easy",
    has_visual: false,
    needs_review: false,
    options: [
      { label: "A", text: "One fourth" },
      { label: "B", text: "Unchanged" },
      { label: "C", text: "Doubled" },
      { label: "D", text: "Halved" },
    ],
    correct_option: "B",
  },
  {
    id: "fallback-2",
    question_number: 2,
    subject_id: 2,
    chapter_id: 2,
    chapter_name: "Thermodynamics",
    question_text: "For an ideal gas in isothermal process, ΔU is:",
    question_image_url: null,
    explanation: "Internal energy of an ideal gas depends only on temperature, which is constant in isothermal process.",
    subtopic: "Isothermal processes",
    difficulty: "easy",
    has_visual: false,
    needs_review: false,
    options: [
      { label: "A", text: "Positive" },
      { label: "B", text: "Negative" },
      { label: "C", text: "Zero" },
      { label: "D", text: "Cannot be determined" },
    ],
    correct_option: "C",
  },
  {
    id: "fallback-3",
    question_number: 3,
    subject_id: 3,
    chapter_id: 3,
    chapter_name: "Plant Kingdom",
    question_text: "Bryophytes are commonly called:",
    question_image_url: null,
    explanation: "Bryophytes are called amphibians of the plant kingdom because they need water for sexual reproduction.",
    subtopic: "Plant kingdom overview",
    difficulty: "easy",
    has_visual: false,
    needs_review: false,
    options: [
      { label: "A", text: "Amphibians of plant kingdom" },
      { label: "B", text: "Naked seed plants" },
      { label: "C", text: "Flowering plants" },
      { label: "D", text: "Marine algae" },
    ],
    correct_option: "A",
  },
  {
    id: "fallback-4",
    question_number: 4,
    subject_id: 4,
    chapter_id: 4,
    chapter_name: "Human Physiology",
    question_text: "Pacemaker of the human heart is:",
    question_image_url: null,
    explanation: "SA node generates rhythmic impulses and initiates each heartbeat, so it acts as the pacemaker.",
    subtopic: "Cardiac conduction system",
    difficulty: "easy",
    has_visual: false,
    needs_review: false,
    options: [
      { label: "A", text: "AV node" },
      { label: "B", text: "SA node" },
      { label: "C", text: "Bundle of His" },
      { label: "D", text: "Purkinje fibers" },
    ],
    correct_option: "B",
  },
];

function normalizeCorrectOptions(
  raw: unknown,
  fallback: string
): ("A" | "B" | "C" | "D")[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const labels = raw
    .map((item) => String(item).toUpperCase())
    .filter((label): label is "A" | "B" | "C" | "D" =>
      ["A", "B", "C", "D"].includes(label)
    );
  if (labels.length === 0) return undefined;
  if (labels.length === 1 && labels[0] === fallback) return undefined;
  return labels;
}

function normalizeOptions(options: unknown) {
  if (!Array.isArray(options)) {
    return [];
  }
  return options
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const row = item as { label?: string; text?: string };
      const label = (row.label || "").toUpperCase();
      return {
        label: (label || "A") as "A" | "B" | "C" | "D",
        text: row.text || "",
      };
    });
}

function normalizeRows(rows: any[], chapters: Map<number, string>) {
  return rows.map((row) => ({
    id: row.id,
    question_number: row.question_number,
    subject_id: row.subject_id,
    chapter_id: row.chapter_id,
    chapter_name: chapters.get(row.chapter_id) || "Unmapped chapter",
    question_text: row.question_text,
    question_image_url: normalizeQuestionImageBucket(row.question_image_url),
    options_image_url: normalizeQuestionImageBucket(row.options_image_url),
    options_display_mode: row.options_display_mode === "numbered" ? "numbered" : "text",
    explanation: row.explanation ?? null,
    subtopic: row.subtopic ?? null,
    difficulty: row.difficulty ?? null,
    has_visual: Boolean(row.has_visual),
    options: normalizeOptions(row.options),
    correct_option: row.correct_option,
    correct_options: normalizeCorrectOptions(row.correct_options, row.correct_option),
    needs_review: Boolean(row.needs_review),
  })) as QuestionRecord[];
}

const QUESTION_SELECT_BASE =
  "id,question_number,subject_id,chapter_id,question_text,question_image_url,options,correct_option,needs_review,explanation";
const QUESTION_SELECT_EXTENDED = `${QUESTION_SELECT_BASE},subtopic,difficulty,has_visual,options_image_url,options_display_mode,correct_options`;

function isMissingColumnError(message: string) {
  return (
    /does not exist/i.test(message) ||
    /Could not find/i.test(message) ||
    /column .* not found/i.test(message)
  );
}

type SupabaseClient = typeof supabaseBrowser;

async function fetchPublishedQuestionsWithFallback(client: SupabaseClient) {
  const selects = [QUESTION_SELECT_EXTENDED, QUESTION_SELECT_BASE];
  let lastError: string | null = null;

  for (const selectFields of selects) {
    const res = await client
      .from("questions")
      .select(selectFields)
      .eq("is_published", true)
      .order("question_number", { ascending: true });

    if (!res.error) {
      return { ...res, selectUsed: selectFields };
    }

    lastError = res.error.message;
    if (!isMissingColumnError(res.error.message)) {
      break;
    }
  }

  return {
    data: null,
    error: { message: lastError ?? "Failed to load questions" },
    selectUsed: null as string | null,
  };
}

export async function getPublishedQuestionsClient(): Promise<QuestionRecord[]> {
  try {
    const response = await fetch("/api/questions", {
      method: "GET",
      cache: "no-store",
    });
    if (response.ok) {
      const payload = (await response.json()) as { questions?: QuestionRecord[] };
      if (Array.isArray(payload.questions) && payload.questions.length > 0) {
        return payload.questions;
      }
    }
  } catch {
    // Fall back to direct browser Supabase access below.
  }

  const questionRes = await fetchPublishedQuestionsWithFallback(supabaseBrowser);
  if (!questionRes.error && questionRes.data && questionRes.data.length > 0) {
    const chapterRes = await supabaseBrowser.from("chapters").select("id,name");
    const chapterMap = new Map<number, string>();
    for (const chapter of chapterRes.data ?? []) {
      chapterMap.set(chapter.id, chapter.name);
    }
    return normalizeRows(questionRes.data, chapterMap);
  }

  return fallbackQuestions;
}

export async function getPublishedQuestionsServer(): Promise<QuestionRecord[]> {
  const [questionRes, chapterRes] = await Promise.all([
    fetchPublishedQuestionsWithFallback(supabaseService),
    supabaseService.from("chapters").select("id,name"),
  ]);

  if (questionRes.error || !questionRes.data) {
    return fallbackQuestions;
  }

  const chapterMap = new Map<number, string>();
  for (const chapter of chapterRes.data ?? []) {
    chapterMap.set(chapter.id, chapter.name);
  }
  return normalizeRows(questionRes.data, chapterMap);
}

export async function getAllQuestionsServer(): Promise<QuestionRecord[]> {
  const [questionRes, chapterRes] = await Promise.all([
    supabaseService
      .from("questions")
      .select(QUESTION_SELECT_EXTENDED)
      .order("question_number", { ascending: true }),
    supabaseService.from("chapters").select("id,name"),
  ]);

  if (questionRes.error || !questionRes.data) {
    // Fallback: try base select without extended columns
    const fallbackRes = await supabaseService
      .from("questions")
      .select(QUESTION_SELECT_BASE)
      .order("question_number", { ascending: true });
    if (fallbackRes.error || !fallbackRes.data) return fallbackQuestions;

    const chapterMap = new Map<number, string>();
    for (const chapter of chapterRes.data ?? []) chapterMap.set(chapter.id, chapter.name);
    return normalizeRows(fallbackRes.data, chapterMap);
  }

  const chapterMap = new Map<number, string>();
  for (const chapter of chapterRes.data ?? []) chapterMap.set(chapter.id, chapter.name);
  return normalizeRows(questionRes.data, chapterMap);
}

export function subjectLabel(subjectId: number) {
  return SUBJECT_FALLBACK[subjectId] ?? "Subject";
}
