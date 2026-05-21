"use client";

// #genai - Score page with Gemini feedback trigger.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ResultCard } from "@/components/ResultCard";
import { readAttempt } from "@/lib/localAttempt";
import { getPublishedQuestionsClient, subjectLabel } from "@/lib/questions";
import { accuracyByField, computeScore } from "@/lib/scoring";
import type { AnalysisOutput, AttemptState, QuestionRecord } from "@/lib/types";

const ANALYSIS_CACHE_VERSION = "v2-question-images";

export default function ResultPage() {
  const params = useParams<{ paperId: string }>();
  const [paperId, setPaperId] = useState("neet-2025");
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [attempt, setAttempt] = useState<AttemptState | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisOutput | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPaperId(params.paperId || "neet-2025");
  }, [params]);

  useEffect(() => {
    let alive = true;
    getPublishedQuestionsClient().then((rows) => {
      if (!alive) return;
      setQuestions(rows);
      setAttempt(readAttempt(paperId));
    });
    return () => {
      alive = false;
    };
  }, [paperId]);

  const score = useMemo(() => computeScore(questions, attempt?.answers ?? {}), [questions, attempt]);
  const subjectStats = useMemo(
    () => accuracyByField(questions, attempt?.answers ?? {}, "subject_id"),
    [questions, attempt]
  );
  const chapterStats = useMemo(
    () => accuracyByField(questions, attempt?.answers ?? {}, "chapter_name"),
    [questions, attempt]
  );

  async function runAnalysis() {
    if (!attempt) return;
    setLoading(true);
    setAnalysisError("");
    const cacheKey = `neet:analysis:${ANALYSIS_CACHE_VERSION}:${paperId}:${JSON.stringify(attempt.answers)}:${JSON.stringify(attempt.timeSpentByQuestion ?? {})}`;
    const cached = window.localStorage.getItem(cacheKey);
    if (cached) {
      setAnalysis(JSON.parse(cached) as AnalysisOutput);
      setLoading(false);
      return;
    }
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attempt }),
      });
      if (!response.ok || !response.body) {
        throw new Error("Analysis endpoint failed");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
      const data = JSON.parse(text) as { analysis: AnalysisOutput };
      setAnalysis(data.analysis);
      window.localStorage.setItem(cacheKey, JSON.stringify(data.analysis));
    } catch (error) {
      setAnalysisError(`Analysis failed: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!attempt) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p>No attempt found for this paper in local storage.</p>
        <Link href="/" className="mt-3 inline-block">
          Back to home
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-6">
      <ResultCard score={score} />

      <section className="rounded border bg-white p-4">
        <h3 className="font-semibold">Subject-wise accuracy</h3>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {subjectStats.map((row) => (
            <div key={row.key} className="rounded bg-slate-50 p-3 text-sm">
              {subjectLabel(Number(row.key))}: {row.correct}/{row.total} ({row.accuracy.toFixed(1)}%)
            </div>
          ))}
        </div>
      </section>

      <section className="rounded border bg-white p-4">
        <h3 className="font-semibold">Chapter-wise accuracy</h3>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {chapterStats.map((row) => (
            <div key={row.key} className="rounded bg-slate-50 p-3 text-sm">
              {row.key}: {row.correct}/{row.total} ({row.accuracy.toFixed(1)}%)
            </div>
          ))}
        </div>
      </section>

      <section className="rounded border bg-white p-4">
        <button
          type="button"
          className="rounded bg-indigo-600 px-4 py-2 text-white"
          onClick={runAnalysis}
          disabled={loading}
        >
          {loading ? "Generating..." : "Get AI Analysis"}
        </button>
        {analysisError ? <p className="mt-3 text-sm text-red-600">{analysisError}</p> : null}
      </section>

      {analysis ? (
        <section className="space-y-4 rounded border bg-white p-4">
          <h3 className="text-lg font-semibold">AI Diagnostic Breakdown</h3>
          <div className="rounded bg-slate-50 p-3 text-sm">
            <strong>Motivation:</strong> {analysis.motivation_note}
          </div>

          <div>
            <h4 className="font-semibold">Global Error Patterns</h4>
            <div className="mt-2 space-y-2">
              {analysis.error_patterns_global.map((row, idx) => (
                <div key={`${row.mistake_type}-${idx}`} className="rounded bg-slate-50 p-3 text-sm">
                  <strong>{row.mistake_type}</strong>: {row.impact} <br />
                  <span className="text-slate-600">Fix: {row.fix}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold">Subject {"->"} Chapter {"->"} Subtopic Drilldown</h4>
            <div className="mt-2 space-y-3">
              {analysis.subject_drilldown.map((subject) => (
                <div key={subject.subject} className="rounded border p-3">
                  <div className="font-semibold">
                    {subject.subject} ({subject.accuracy_percent}% accuracy, {subject.time_spent_seconds}s spent)
                  </div>
                  {subject.weak_chapters.map((chapter) => (
                    <div key={`${subject.subject}-${chapter.chapter}`} className="ml-3 mt-2 rounded bg-slate-50 p-2">
                      <div className="font-medium">{chapter.chapter}</div>
                      {chapter.subtopics.map((subtopic) => (
                        <div key={subtopic.subtopic} className="ml-3 mt-1 text-sm">
                          <div className="font-medium">{subtopic.subtopic}</div>
                          {subtopic.mistake_type_breakdown.map((mistake) => (
                            <div key={`${subtopic.subtopic}-${mistake.mistake_type}`} className="ml-3 mt-1">
                              <strong>{mistake.mistake_type}</strong> (Q{mistake.question_numbers.join(", Q")}):{" "}
                              {mistake.action}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded bg-slate-50 p-3 text-sm">
              <h5 className="font-semibold">Time Audit</h5>
              <ul className="mt-2 list-disc pl-5">
                {analysis.time_audit.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="rounded bg-slate-50 p-3 text-sm">
              <h5 className="font-semibold">Negative Marking Advice</h5>
              <ul className="mt-2 list-disc pl-5">
                {analysis.negative_marking_advice.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded bg-slate-50 p-3 text-sm">
            <h5 className="font-semibold">14-day plan</h5>
            <div className="mt-2 space-y-2">
              {analysis.fourteen_day_plan.map((day) => (
                <div key={day.day}>
                  <strong>Day {day.day}</strong> - {day.target}
                  <ul className="list-disc pl-5">
                    {day.tasks.map((task) => (
                      <li key={task}>{task}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded bg-slate-50 p-3 text-sm">
            <h5 className="font-semibold">Quick wins</h5>
            <ul className="mt-2 list-disc pl-5">
              {analysis.quick_wins.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </main>
  );
}
