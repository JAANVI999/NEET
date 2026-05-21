// #genai - Scoring and aggregation utilities.
import { isAnswerCorrect } from "@/lib/answers";
import type { QuestionRecord, ScoreBreakdown } from "@/lib/types";

export function computeScore(
  questions: QuestionRecord[],
  answers: Record<number, "A" | "B" | "C" | "D">
): ScoreBreakdown {
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;

  for (const question of questions) {
    const selected = answers[question.question_number];
    if (!selected) {
      unanswered += 1;
      continue;
    }
    if (isAnswerCorrect(question, selected)) {
      correct += 1;
    } else {
      incorrect += 1;
    }
  }

  const score = correct * 4 - incorrect;
  const totalAttempted = correct + incorrect;
  const accuracyPercent = totalAttempted === 0 ? 0 : (correct / totalAttempted) * 100;

  return {
    total: questions.length,
    correct,
    incorrect,
    unanswered,
    score,
    accuracyPercent,
  };
}

export function accuracyByField(
  questions: QuestionRecord[],
  answers: Record<number, "A" | "B" | "C" | "D">,
  field: "subject_id" | "chapter_name"
) {
  const stats = new Map<string, { total: number; correct: number }>();
  for (const question of questions) {
    const key = field === "subject_id" ? String(question.subject_id) : question.chapter_name;
    const existing = stats.get(key) ?? { total: 0, correct: 0 };
    existing.total += 1;
    const selected = answers[question.question_number];
    if (selected && isAnswerCorrect(question, selected)) {
      existing.correct += 1;
    }
    stats.set(key, existing);
  }
  return [...stats.entries()].map(([key, value]) => ({
    key,
    total: value.total,
    correct: value.correct,
    accuracy: value.total === 0 ? 0 : (value.correct / value.total) * 100,
  }));
}
