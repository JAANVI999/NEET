// #genai - Exam header with timer and subject grouping.
import { subjectLabel } from "@/lib/questions";

type ExamHeaderProps = {
  timeLeftSec: number;
  currentSubjectId: number;
  onJumpToSubject: (subjectId: number) => void;
};

function toClock(totalSec: number) {
  const hr = Math.max(0, Math.floor(totalSec / 3600));
  const min = Math.max(0, Math.floor((totalSec % 3600) / 60));
  const sec = Math.max(0, totalSec % 60);
  return `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function ExamHeader(props: ExamHeaderProps) {
  const { timeLeftSec, currentSubjectId, onJumpToSubject } = props;
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-white p-3">
      <h1 className="text-lg font-bold">NEET 2025 Full-Length Practice</h1>
      <div className={`rounded px-3 py-1 font-semibold ${timeLeftSec < 600 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
        {toClock(timeLeftSec)}
      </div>
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4].map((id) => (
          <button
            type="button"
            key={id}
            className={`rounded border px-3 py-1 text-sm ${currentSubjectId === id ? "border-indigo-600 bg-indigo-100" : "border-slate-300"}`}
            onClick={() => onJumpToSubject(id)}
          >
            {subjectLabel(id)}
          </button>
        ))}
      </div>
    </header>
  );
}
