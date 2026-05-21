"use client";

// #genai - Main exam runtime page.
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ExamHeader } from "@/components/ExamHeader";
import { QuestionPalette } from "@/components/QuestionPalette";
import { QuestionView } from "@/components/QuestionView";
import { createFreshAttempt, readAttempt, saveAttempt } from "@/lib/localAttempt";
import { getPublishedQuestionsClient, subjectLabel } from "@/lib/questions";
import type { AttemptState, OptionLabel, QuestionRecord } from "@/lib/types";

export default function ExamPage() {
  const router = useRouter();
  const params = useParams<{ paperId: string }>();
  const [paperId, setPaperId] = useState("neet-2025");
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [attempt, setAttempt] = useState<AttemptState | null>(null);
  const [reportMessage, setReportMessage] = useState("");

  useEffect(() => {
    const next = params.paperId;
    setPaperId(next && next !== "undefined" ? next : "neet-2025");
  }, [params]);

  useEffect(() => {
    let isMounted = true;
    const routePaperId = params.paperId;
    const resolvedPaperId =
      routePaperId && routePaperId !== "undefined" ? routePaperId : "neet-2025";

    getPublishedQuestionsClient()
      .then((rows) => {
        if (!isMounted) return;
        const existing = readAttempt(resolvedPaperId);
        // #genai - Finished exams open result; a new attempt is started only from instructions (clears storage there).
        if (existing?.submittedAt) {
          router.replace(`/test/${resolvedPaperId}/result`);
          return;
        }
        const nextAttempt = existing
          ? {
              ...existing,
              timeSpentByQuestion: existing.timeSpentByQuestion ?? {},
              lastQuestionStartAt: Date.now(),
            }
          : createFreshAttempt(resolvedPaperId);

        const safeIndex =
          rows.length > 0 ? Math.min(Math.max(0, nextAttempt.currentIndex), rows.length - 1) : 0;
        const normalizedAttempt = { ...nextAttempt, currentIndex: safeIndex };

        setQuestions(rows);
        setAttempt(normalizedAttempt);
        if (!existing) {
          saveAttempt(normalizedAttempt);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [paperId, params.paperId, router]);

  useEffect(() => {
    if (!attempt) return;
    const intervalId = window.setInterval(() => {
      setAttempt((prev) => {
        if (!prev) return prev;
        if (prev.timeLeftSec <= 0) {
          const finalState = { ...prev, timeLeftSec: 0, submittedAt: Date.now() };
          saveAttempt(finalState);
          router.push(`/test/${paperId}/result`);
          return finalState;
        }
        const next = { ...prev, timeLeftSec: prev.timeLeftSec - 1 };
        saveAttempt(next);
        return next;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [attempt, paperId, router]);

  const current = attempt ? questions[attempt.currentIndex] : null;
  const answered = useMemo(
    () => new Set(Object.keys(attempt?.answers ?? {}).map((key) => Number(key))),
    [attempt]
  );
  const marked = useMemo(() => new Set(attempt?.markedForReview ?? []), [attempt]);
  const visited = useMemo(() => new Set(attempt?.visited ?? []), [attempt]);

  function updateAttempt(mutator: (prev: AttemptState) => AttemptState) {
    setAttempt((prev) => {
      if (!prev) return prev;
      const next = mutator(prev);
      saveAttempt(next);
      return next;
    });
  }

  function withTrackedQuestionTime(prev: AttemptState, nextIndex: number) {
    const activeQuestion = questions[prev.currentIndex];
    const now = Date.now();
    const elapsedSec =
      prev.lastQuestionStartAt && activeQuestion
        ? Math.max(0, Math.round((now - prev.lastQuestionStartAt) / 1000))
        : 0;
    const nextTimeSpent = { ...prev.timeSpentByQuestion };
    if (activeQuestion) {
      nextTimeSpent[activeQuestion.question_number] =
        (nextTimeSpent[activeQuestion.question_number] ?? 0) + elapsedSec;
    }
    return {
      ...prev,
      currentIndex: nextIndex,
      timeSpentByQuestion: nextTimeSpent,
      lastQuestionStartAt: now,
    };
  }

  function goNext() {
    updateAttempt((prev) => {
      const nextIndex = Math.min(prev.currentIndex + 1, questions.length - 1);
      const nextQuestionNum = questions[nextIndex]?.question_number;
      const visitedNext = new Set(prev.visited);
      if (nextQuestionNum) visitedNext.add(nextQuestionNum);
      return { ...withTrackedQuestionTime(prev, nextIndex), visited: [...visitedNext] };
    });
  }

  function clearResponse() {
    if (!current) return;
    updateAttempt((prev) => {
      const nextAnswers = { ...prev.answers };
      delete nextAnswers[current.question_number];
      return { ...prev, answers: nextAnswers };
    });
  }

  function submitExam() {
    updateAttempt((prev) => ({
      ...withTrackedQuestionTime(prev, prev.currentIndex),
      submittedAt: Date.now(),
    }));
    router.push(`/test/${paperId}/result`);
  }

  if (!attempt || !current) {
    return (
      <main className="p-6">
        <p>Loading questions...</p>
      </main>
    );
  }

  return (
    <main>
      <ExamHeader
        timeLeftSec={attempt.timeLeftSec}
        currentSubjectId={current.subject_id}
        onJumpToSubject={(subjectId) => {
          const subjectQuestions = questions
            .map((question, index) => ({ question, index }))
            .filter((entry) => entry.question.subject_id === subjectId);
          const firstUnanswered = subjectQuestions.find(
            (entry) => !attempt.answers[entry.question.question_number]
          );
          const target = firstUnanswered?.index ?? subjectQuestions[0]?.index;
          if (target === undefined) return;
          updateAttempt((prev) => withTrackedQuestionTime(prev, target));
        }}
      />

      <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[1fr_280px]">
        <section className="space-y-4">
          <div className="rounded border bg-white p-3 text-sm text-slate-600">
            Subject: <strong>{subjectLabel(current.subject_id)}</strong>
          </div>
          <QuestionView
            question={current}
            subjectLabel={subjectLabel(current.subject_id)}
            selected={attempt.answers[current.question_number]}
            onSelect={(option: OptionLabel) => {
              updateAttempt((prev) => ({
                ...prev,
                answers: { ...prev.answers, [current.question_number]: option },
              }));
            }}
            onReport={async () => {
              try {
                const response = await fetch("/api/question-report", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    questionId: current.id,
                    reason: "User flagged diagram or formatting issue.",
                  }),
                });
                if (!response.ok) {
                  throw new Error("Failed to report question");
                }
                setReportMessage("Thanks, this question was flagged for curation.");
              } catch (error) {
                setReportMessage(`Unable to report: ${(error as Error).message}`);
              }
            }}
          />
          {reportMessage ? (
            <p className="rounded bg-amber-50 p-2 text-sm text-amber-700">{reportMessage}</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button className="rounded border px-3 py-2" onClick={clearResponse} type="button">
              Clear Response
            </button>
            <button
              className="rounded border px-3 py-2"
              onClick={() => {
                updateAttempt((prev) => {
                  const markSet = new Set(prev.markedForReview);
                  if (markSet.has(current.question_number)) markSet.delete(current.question_number);
                  else markSet.add(current.question_number);
                  return { ...prev, markedForReview: [...markSet] };
                });
                goNext();
              }}
              type="button"
            >
              Mark for Review & Next
            </button>
            <button
              className="rounded bg-indigo-600 px-3 py-2 text-white"
              onClick={goNext}
              type="button"
            >
              Save & Next
            </button>
            <button
              className="ml-auto rounded bg-emerald-600 px-3 py-2 text-white"
              onClick={submitExam}
              type="button"
            >
              Submit Exam
            </button>
          </div>
        </section>

        <QuestionPalette
          total={questions.length}
          current={current.question_number}
          answered={answered}
          marked={marked}
          visited={visited}
          onSelect={(index) => updateAttempt((prev) => withTrackedQuestionTime(prev, index))}
        />
      </div>
    </main>
  );
}
