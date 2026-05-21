// #genai - Normalize AI analysis responses into a stable frontend-safe shape.
import type { AnalysisOutput } from "@/lib/types";

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "")).filter(Boolean);
}

export function normalizeAnalysisOutput(input: unknown): AnalysisOutput {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const summary = (raw.summary_scoreboard ?? {}) as Record<string, unknown>;

  return {
    summary_scoreboard: {
      score: Number(summary.score ?? 0),
      correct: Number(summary.correct ?? 0),
      incorrect: Number(summary.incorrect ?? 0),
      unanswered: Number(summary.unanswered ?? 0),
      accuracy_percent: Number(summary.accuracy_percent ?? 0),
      percentile_estimate_note: String(summary.percentile_estimate_note ?? ""),
    },
    subject_drilldown: Array.isArray(raw.subject_drilldown)
      ? (raw.subject_drilldown as AnalysisOutput["subject_drilldown"])
      : [],
    error_patterns_global: Array.isArray(raw.error_patterns_global)
      ? (raw.error_patterns_global as AnalysisOutput["error_patterns_global"])
      : [],
    time_audit: asStringArray(raw.time_audit),
    negative_marking_advice: asStringArray(raw.negative_marking_advice),
    fourteen_day_plan: Array.isArray(raw.fourteen_day_plan)
      ? (raw.fourteen_day_plan as AnalysisOutput["fourteen_day_plan"])
      : [],
    quick_wins: asStringArray(raw.quick_wins),
    strong_chapters: asStringArray(raw.strong_chapters),
    motivation_note: String(raw.motivation_note ?? ""),
  };
}
