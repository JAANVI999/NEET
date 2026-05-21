"use client";

// #genai - Dev/test helper: auto-fills exam answers with an intentional pattern for testing AI analysis.
// Physics: 75% correct (strong), Chemistry: 50% (average), Botany: 22% (very weak), Zoology: 80% (strong).
// Simulates realistic per-question time spent so the time-audit section of the analysis is populated too.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getPublishedQuestionsClient } from "@/lib/questions";
import { saveAttempt, EXAM_DURATION_SECONDS } from "@/lib/localAttempt";
import type { OptionLabel, QuestionRecord } from "@/lib/types";

const SUBJECT_ACCURACY: Record<number, number> = {
  1: 0.75, // Physics — strong
  2: 0.50, // Chemistry — average
  3: 0.22, // Botany — weak
  4: 0.80, // Zoology — strong
};

const OPTIONS: OptionLabel[] = ["A", "B", "C", "D"];

function wrongOption(correct: OptionLabel): OptionLabel {
  const idx = OPTIONS.indexOf(correct);
  return OPTIONS[(idx + 1) % 4];
}

// Deterministic pseudo-random using question number as seed (no Math.random so fills are reproducible)
function seededBool(questionNumber: number, threshold: number): boolean {
  return (questionNumber * 2654435761) % 100 < threshold * 100;
}

function buildTestAttempt(paperId: string, questions: QuestionRecord[]) {
  const answers: Record<number, OptionLabel> = {};
  const timeSpentByQuestion: Record<number, number> = {};
  const visited: number[] = [];

  for (const q of questions) {
    const accuracy = SUBJECT_ACCURACY[q.subject_id] ?? 0.5;
    const isCorrect = seededBool(q.question_number, accuracy);
    answers[q.question_number] = isCorrect ? q.correct_option : wrongOption(q.correct_option);

    // Simulate time: harder questions or wrong answers take longer
    const base = isCorrect ? 55 : 90;
    const jitter = (q.question_number * 17) % 40;
    timeSpentByQuestion[q.question_number] = base + jitter;

    visited.push(q.question_number);
  }

  return {
    paperId,
    startedAt: Date.now() - 6000 * 1000, // pretend started 100 minutes ago
    timeLeftSec: EXAM_DURATION_SECONDS - 6000,
    currentIndex: 0,
    answers,
    markedForReview: [],
    visited,
    timeSpentByQuestion,
    lastQuestionStartAt: Date.now(),
    submittedAt: Date.now(),
  };
}

export function TestFillButton({ paperId }: { paperId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleFill() {
    setLoading(true);
    try {
      const questions = await getPublishedQuestionsClient();
      const attempt = buildTestAttempt(paperId, questions);
      saveAttempt(attempt);
      router.push(`/test/${paperId}/result`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleFill}
      disabled={loading}
      className="rounded border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-60"
    >
      {loading ? "Filling answers…" : "⚡ Quick Test Fill (skip exam)"}
    </button>
  );
}
