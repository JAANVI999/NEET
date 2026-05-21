// #genai - Resolve correct option(s) for scoring and display.
import type { OptionLabel, QuestionRecord } from "@/lib/types";

export function getCorrectOptions(question: QuestionRecord): OptionLabel[] {
  if (question.correct_options?.length) {
    return question.correct_options;
  }
  return [question.correct_option];
}

export function isAnswerCorrect(question: QuestionRecord, selected: OptionLabel): boolean {
  return getCorrectOptions(question).includes(selected);
}
