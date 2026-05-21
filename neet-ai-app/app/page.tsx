// #genai - Landing page for exam start.
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <h1 className="text-3xl font-bold">NEET 2025 Practice Web App</h1>
        <p className="mt-3 text-slate-700">
          Attempt the full 200-minute paper with 180 MCQs, then get subject and chapter-level
          performance plus Gemini-powered improvement guidance.
        </p>
        <ul className="mt-5 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Marking scheme: +4 for correct, -1 for incorrect</li>
          <li>Timer and answer state auto-save to localStorage</li>
          <li>Post-exam AI analysis based on your weak chapters</li>
        </ul>
        <div className="mt-6 flex gap-3">
          <Link
            href="/test/neet-2025/instructions"
            className="rounded bg-indigo-600 px-4 py-2 font-medium text-white no-underline hover:bg-indigo-700"
          >
            Start NEET 2025
          </Link>
          <Link href="/admin/review" className="rounded border px-4 py-2 no-underline">
            Admin Review
          </Link>
        </div>
      </div>
    </main>
  );
}
