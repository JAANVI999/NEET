// #genai - Compact score summary card.
import type { ScoreBreakdown } from "@/lib/types";

type ResultCardProps = {
  score: ScoreBreakdown;
};

export function ResultCard({ score }: ResultCardProps) {
  return (
    <section className="rounded border bg-white p-4">
      <h2 className="text-xl font-bold">Your Result</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Score" value={String(score.score)} />
        <Stat label="Correct" value={String(score.correct)} />
        <Stat label="Incorrect" value={String(score.incorrect)} />
        <Stat label="Unanswered" value={String(score.unanswered)} />
        <Stat label="Accuracy" value={`${score.accuracyPercent.toFixed(1)}%`} />
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-slate-50 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}
