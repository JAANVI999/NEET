// #genai - When options are numbered in the diagram (1–4), show A) 1, B) 2, etc.
import type { QuestionOption, QuestionRecord } from "@/lib/types";

const NUMBERED_OPTION_QUESTIONS = new Set([52, 59, 61, 86]);

export function usesNumberedOptions(question: QuestionRecord): boolean {
  if (question.options_display_mode === "numbered") return true;
  if (NUMBERED_OPTION_QUESTIONS.has(question.question_number)) return true;
  if (question.options_image_url) return true;

  if (!question.question_image_url) return false;

  const texts = question.options.map((o) => o.text.trim());
  if (texts.every((t) => /^\[Image/i.test(t) || /^\(image of/i.test(t))) return true;
  if (texts.some((t) => t.length > 35 && /\\xrightarrow|\\\\rightarrow|→|->/i.test(t))) return true;

  return false;
}

export function getOptionDisplayText(
  option: QuestionOption,
  index: number,
  numbered: boolean
): string {
  if (numbered) return String(index + 1);
  return option.text;
}

export function normalizeQuestionImageBucket(url: string | null | undefined): string | null {
  if (!url) return null;
  // Fix old bucket name and stale /2025/ subfolder prefix
  return url
    .replace("/question-diagrams/", "/question-images/")
    .replace("/question-images/2025/", "/question-images/");
}

export function diagramImageUrl(url: string | null | undefined): string | null {
  const normalized = normalizeQuestionImageBucket(url);
  if (!normalized) return null;
  const separator = normalized.includes("?") ? "&" : "?";
  return `${normalized}${separator}v=5`;
}
