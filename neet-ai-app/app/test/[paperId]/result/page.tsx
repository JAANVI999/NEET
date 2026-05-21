"use client";

// #genai - Score page with Gemini feedback; AI analysis gated behind auth, stored in Supabase.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ResultCard } from "@/components/ResultCard";
import { AuthModal } from "@/components/AuthModal";
import { AuthNav } from "@/components/AuthNav";
import { useAuth } from "@/lib/authContext";
import { normalizeAnalysisOutput } from "@/lib/analysis";
import { readAttempt } from "@/lib/localAttempt";
import { getPublishedQuestionsClient, subjectLabel } from "@/lib/questions";
import { accuracyByField, computeScore } from "@/lib/scoring";
import type { AnalysisOutput, AttemptState, QuestionRecord } from "@/lib/types";

const AUTO_ANALYZE_STORAGE_KEY = "neet:autoAnalyzePaperId";

export default function ResultPage() {
  const params = useParams<{ paperId: string }>();
  const [paperId, setPaperId] = useState("neet-2025");
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [attempt, setAttempt] = useState<AttemptState | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisOutput | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [autoRunPending, setAutoRunPending] = useState(false);

  const { user, loading: authLoading } = useAuth();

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
    return () => { alive = false; };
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

  // Load existing analysis from DB when user is logged in
  useEffect(() => {
    if (!user || !attempt || analysis) return;
    fetch(`/api/exam-analyses?paperId=${encodeURIComponent(paperId)}`, {
      method: "GET",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) return;
        const payload = (await response.json()) as { analysis?: unknown };
        if (payload.analysis) setAnalysis(normalizeAnalysisOutput(payload.analysis));
      })
      .catch(() => {
        // #genai - Failing to load historical analysis should not break result rendering.
      });
  }, [user, attempt, paperId, analysis]);

  const runAnalysis = useCallback(async () => {
    if (!attempt || !user) return;
    setLoading(true);
    setAnalysisError("");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attempt }),
      });
      if (!response.ok || !response.body) throw new Error("Analysis endpoint failed");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
      const data = JSON.parse(text) as { analysis?: unknown; error?: string };
      if (!data.analysis) throw new Error(data.error || "Empty analysis response");
      const normalized = normalizeAnalysisOutput(data.analysis);
      setAnalysis(normalized);

      // Persist analysis to Supabase
      const saveResponse = await fetch("/api/exam-analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperId,
          answers: attempt.answers,
          timeSpent: attempt.timeSpentByQuestion ?? {},
          scoreCorrect: score.correct,
          scoreIncorrect: score.incorrect,
          scoreTotal: score.total,
          analysis: normalized,
        }),
      });
      if (!saveResponse.ok) {
        const payload = (await saveResponse.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Failed to persist analysis");
      }
    } catch (error) {
      setAnalysisError(`Analysis failed: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [attempt, user, paperId, score]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const pendingPaperId = window.localStorage.getItem(AUTO_ANALYZE_STORAGE_KEY);
    if (pendingPaperId === paperId) {
      setAutoRunPending(true);
    }
  }, [paperId]);

  useEffect(() => {
    if (!autoRunPending || !user || !attempt || loading) return;
    window.localStorage.removeItem(AUTO_ANALYZE_STORAGE_KEY);
    setAutoRunPending(false);
    runAnalysis();
  }, [autoRunPending, user, attempt, loading, runAnalysis]);

  // Called when auth modal succeeds — auto-trigger analysis
  function handleAuthSuccess() {
    setShowAuthModal(false);
    setAutoRunPending(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(AUTO_ANALYZE_STORAGE_KEY, paperId);
    }
  }

  function handleGetAnalysisClick() {
    if (!user) {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTO_ANALYZE_STORAGE_KEY, paperId);
      }
      setShowAuthModal(true);
    } else {
      runAnalysis();
    }
  }

  // #genai - Subject colour palette used across score cards, drilldown, and badges.
  const subjectMeta: Record<string, { bg: string; border: string; text: string; bar: string; dot: string }> = {
    Physics:   { bg: "bg-blue-50",   border: "border-blue-200",   text: "text-blue-800",   bar: "bg-blue-500",   dot: "bg-blue-500"  },
    Chemistry: { bg: "bg-amber-50",  border: "border-amber-200",  text: "text-amber-800",  bar: "bg-amber-500",  dot: "bg-amber-500" },
    Botany:    { bg: "bg-emerald-50",border: "border-emerald-200",text: "text-emerald-800",bar: "bg-emerald-500",dot: "bg-emerald-500"},
    Zoology:   { bg: "bg-violet-50", border: "border-violet-200", text: "text-violet-800", bar: "bg-violet-500",  dot: "bg-violet-500"},
  };
  const defaultSubjectMeta = { bg: "bg-slate-50", border: "border-slate-200", text: "text-slate-800", bar: "bg-slate-400", dot: "bg-slate-400" };

  const mistakeMeta: Record<string, { label: string; chip: string }> = {
    concept_gap:              { label: "Concept Gap",         chip: "bg-red-100 text-red-700"     },
    formula_misremembered:    { label: "Formula Error",       chip: "bg-orange-100 text-orange-700"},
    silly_mistake:            { label: "Silly Mistake",       chip: "bg-yellow-100 text-yellow-700"},
    time_pressure:            { label: "Time Pressure",       chip: "bg-rose-100 text-rose-700"   },
    negative_marking_gamble:  { label: "Neg. Marking Gamble", chip: "bg-pink-100 text-pink-700"   },
    option_misread:           { label: "Option Misread",      chip: "bg-purple-100 text-purple-700"},
    diagram_misread:          { label: "Diagram Misread",     chip: "bg-indigo-100 text-indigo-700"},
    language_trap:            { label: "Language Trap",       chip: "bg-teal-100 text-teal-700"   },
    unit_conversion_error:    { label: "Unit Error",          chip: "bg-cyan-100 text-cyan-700"   },
    sign_error:               { label: "Sign Error",          chip: "bg-lime-100 text-lime-700"   },
  };
  const defaultMistake = { label: "Other", chip: "bg-slate-100 text-slate-700" };

  if (!attempt) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p>No attempt found for this paper in local storage.</p>
        <Link href="/" className="mt-3 inline-block text-indigo-600 underline">Back to home</Link>
      </main>
    );
  }

  const accuracy = score.total > 0 ? ((score.correct / score.total) * 100) : 0;
  const maxScore = score.total * 4;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      {showAuthModal && (
        <AuthModal
          onSuccess={handleAuthSuccess}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {/* ── Top nav ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm no-underline hover:bg-slate-50 transition-colors"
        >
          ← Back to Home
        </Link>
        <AuthNav />
      </div>

      {/* ── Score Hero ── */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-lg">
        <div className="px-6 py-5">
          <p className="text-sm font-medium uppercase tracking-widest text-indigo-200">Your Score</p>
          <div className="mt-3 flex items-end gap-3">
            <span className="text-7xl font-extrabold leading-none">{score.score}</span>
            <span className="mb-2 text-2xl font-light text-indigo-300">/ {maxScore}</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-indigo-500 pt-4 text-center">
            <div>
              <p className="text-2xl font-bold text-emerald-300">{score.correct}</p>
              <p className="text-xs text-indigo-200">Correct</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-rose-300">{score.incorrect}</p>
              <p className="text-xs text-indigo-200">Wrong</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-200">{score.unanswered}</p>
              <p className="text-xs text-indigo-200">Unanswered</p>
            </div>
          </div>
        </div>
        {/* accuracy bar */}
        <div className="bg-indigo-900/40 px-6 py-3">
          <div className="flex items-center justify-between text-xs text-indigo-200">
            <span>Overall accuracy</span>
            <span className="font-semibold">{accuracy.toFixed(1)}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-indigo-900">
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${accuracy}%` }} />
          </div>
        </div>
      </section>

      {/* ── Subject Cards ── */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">Subject Performance</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {subjectStats.map((row) => {
            const label = subjectLabel(Number(row.key));
            const meta = subjectMeta[label] ?? defaultSubjectMeta;
            return (
              <div key={row.key} className={`rounded-xl border ${meta.bg} ${meta.border} p-4`}>
                <p className={`text-xs font-semibold uppercase tracking-wide ${meta.text}`}>{label}</p>
                <p className="mt-1 text-3xl font-bold text-slate-800">{row.accuracy.toFixed(0)}%</p>
                <p className="text-xs text-slate-500">{row.correct}/{row.total} correct</p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className={`h-full rounded-full ${meta.bar}`} style={{ width: `${row.accuracy}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Chapter accuracy ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-500">Chapter-wise Accuracy</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {chapterStats.map((row) => (
            <div key={row.key} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-700">{row.key}</p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${row.accuracy >= 70 ? "bg-emerald-500" : row.accuracy >= 40 ? "bg-amber-500" : "bg-rose-500"}`}
                    style={{ width: `${row.accuracy}%` }}
                  />
                </div>
              </div>
              <span className="shrink-0 text-sm font-semibold text-slate-600">{row.accuracy.toFixed(0)}%</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── AI Analysis Gate ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {!authLoading && !user && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
            <span className="mt-0.5 text-xl">✨</span>
            <div>
              <p className="font-semibold text-indigo-800">Unlock Your AI Report</p>
              <p className="mt-0.5 text-sm text-indigo-600">Get a personalised diagnostic breakdown, chapter drilldown, and a 14-day study plan — powered by Gemini.</p>
            </div>
          </div>
        )}
        {user && !analysis && (
          <p className="mb-4 text-sm text-slate-500">
            Signed in as <strong className="text-slate-700">{user.email}</strong> — your analysis will be saved automatically.
          </p>
        )}
        <button
          type="button"
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          onClick={handleGetAnalysisClick}
          disabled={loading || authLoading}
        >
          {loading ? (
            <><span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Generating (this takes ~60s)…</>
          ) : analysis ? (
            <><span>🔄</span> Regenerate AI Analysis</>
          ) : user ? (
            <><span>✨</span> Get AI Analysis</>
          ) : (
            <><span>✨</span> Sign up to Get AI Analysis</>
          )}
        </button>
        {analysisError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {analysisError}
          </div>
        )}
      </section>

      {analysis && (
        <div className="space-y-6">
          {/* ── Motivation Banner ── */}
          <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-6 shadow-sm">
            <div className="flex gap-4">
              <span className="mt-0.5 text-3xl">🎯</span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Coach's Note</p>
                <p className="mt-1 text-base leading-relaxed text-slate-700">{analysis.motivation_note}</p>
                {analysis.summary_scoreboard?.percentile_estimate_note && (
                  <p className="mt-2 text-sm italic text-slate-500">{analysis.summary_scoreboard.percentile_estimate_note}</p>
                )}
              </div>
            </div>
          </section>

          {/* ── Global Error Patterns ── */}
          {(analysis.error_patterns_global ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">Top Error Patterns</h2>
              <div className="space-y-3">
                {(analysis.error_patterns_global ?? []).map((row, idx) => {
                  const m = mistakeMeta[row.mistake_type] ?? defaultMistake;
                  return (
                    <div key={`${row.mistake_type}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex flex-wrap items-start gap-3">
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.chip}`}>{m.label}</span>
                        <p className="text-sm font-medium text-slate-700">{row.impact}</p>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <span className="mt-0.5 text-base">💡</span>
                        <p className="text-sm text-slate-600">{row.fix}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Subject → Chapter Drilldown ── */}
          {(analysis.subject_drilldown ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">Subject · Chapter · Subtopic Drilldown</h2>
              <div className="space-y-4">
                {(analysis.subject_drilldown ?? []).map((subject) => {
                  const meta = subjectMeta[subject.subject] ?? defaultSubjectMeta;
                  const scoreSign = subject.score_contribution >= 0 ? "+" : "";
                  return (
                    <div key={subject.subject} className={`rounded-2xl border ${meta.border} ${meta.bg} overflow-hidden shadow-sm`}>
                      {/* Subject header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className={`h-3 w-3 rounded-full ${meta.dot}`} />
                          <span className={`text-base font-bold ${meta.text}`}>{subject.subject}</span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm">
                          <span className="rounded-lg bg-white/70 px-3 py-1 font-semibold text-slate-700">
                            {subject.accuracy_percent}% accuracy
                          </span>
                          <span className={`rounded-lg bg-white/70 px-3 py-1 font-semibold ${subject.score_contribution >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                            {scoreSign}{subject.score_contribution} marks
                          </span>
                          <span className="rounded-lg bg-white/70 px-3 py-1 text-slate-500">
                            {Math.round(subject.time_spent_seconds / 60)} min spent
                          </span>
                        </div>
                      </div>
                      {/* Chapters */}
                      {(subject.weak_chapters ?? []).length > 0 && (
                        <div className="divide-y divide-white/60 border-t border-white/60 bg-white/50 px-5 py-3 space-y-4">
                          {(subject.weak_chapters ?? []).map((chapter) => (
                            <div key={chapter.chapter} className="pt-3 first:pt-0">
                              <p className="font-semibold text-slate-800">{chapter.chapter}</p>
                              {(chapter.subtopics ?? []).map((subtopic) => (
                                <div key={subtopic.subtopic} className="mt-3 ml-3 space-y-2">
                                  {subtopic.subtopic !== chapter.chapter && (
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{subtopic.subtopic}</p>
                                  )}
                                  {(subtopic.mistake_type_breakdown ?? []).map((mistake) => {
                                    const m = mistakeMeta[mistake.mistake_type] ?? defaultMistake;
                                    return (
                                      <div key={`${subtopic.subtopic}-${mistake.mistake_type}`} className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
                                        <div className="flex flex-wrap items-center gap-2 mb-2">
                                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${m.chip}`}>{m.label}</span>
                                          <div className="flex flex-wrap gap-1">
                                            {mistake.question_numbers.map((qn) => (
                                              <span key={qn} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-600">Q{qn}</span>
                                            ))}
                                          </div>
                                        </div>
                                        <p className="text-sm leading-relaxed text-slate-700">{mistake.action}</p>
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Time Audit + Negative Marking ── */}
          <div className="grid gap-4 md:grid-cols-2">
            {(analysis.time_audit ?? []).length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xl">⏱</span>
                  <h2 className="font-semibold text-amber-800">Time Audit</h2>
                </div>
                <ul className="space-y-2">
                  {(analysis.time_audit ?? []).map((item, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-700">
                      <span className="mt-0.5 shrink-0 text-amber-500">▶</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(analysis.negative_marking_advice ?? []).length > 0 && (
              <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xl">⚠️</span>
                  <h2 className="font-semibold text-rose-800">Negative Marking Strategy</h2>
                </div>
                <ul className="space-y-2">
                  {(analysis.negative_marking_advice ?? []).map((item, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-700">
                      <span className="mt-0.5 shrink-0 text-rose-400">▶</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* ── Quick Wins ── */}
          {(analysis.quick_wins ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">⚡ Quick Wins — Highest Yield Fixes</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(analysis.quick_wins ?? []).map((item, i) => (
                  <div key={i} className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 shadow-sm">
                    <p className="text-sm leading-relaxed text-slate-700">{item}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Strong Chapters ── */}
          {(analysis.strong_chapters ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">💪 Strong Chapters — Keep Revising</h2>
              <div className="flex flex-wrap gap-2">
                {(analysis.strong_chapters ?? []).map((ch) => (
                  <span key={ch} className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
                    ✓ {ch}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* ── 14-day Plan ── */}
          {(analysis.fourteen_day_plan ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">📅 Your 14-Day Study Plan</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {(analysis.fourteen_day_plan ?? []).map((day) => (
                  <div key={day.day} className="rounded-xl border border-indigo-100 bg-white p-4 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                        {day.day}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 leading-snug">{day.target}</p>
                        <ul className="mt-2 space-y-1">
                          {(day.tasks ?? []).map((task, ti) => (
                            <li key={ti} className="flex gap-2 text-sm text-slate-600">
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                              {task}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
