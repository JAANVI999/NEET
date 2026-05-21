"use client";

// #genai - Landing: anyone can start the test; admin tools need is_admin; AI report needs sign-up on result page.
import Link from "next/link";
import { AuthNav } from "@/components/AuthNav";
import { useAuth } from "@/lib/authContext";

export default function HomePage() {
  const { profile, loading, profileLoading } = useAuth();
  const isAdmin = profile?.is_admin === true;

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-3xl font-bold">NEET 2025 Practice Web App</h1>
          <AuthNav />
        </div>
        <p className="mt-3 text-slate-700">
          Attempt the full 200-minute paper with 180 MCQs, then get subject and chapter-level
          performance plus Gemini-powered improvement guidance.
        </p>
        <ul className="mt-5 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Marking scheme: +4 for correct, -1 for incorrect</li>
          <li>Timer and answer state auto-save to localStorage — no sign-in required</li>
          <li>Personalised AI analysis after the test (free sign-up on the result page)</li>
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!loading && (
            <Link
              href="/test/neet-2025/instructions"
              className="rounded bg-indigo-600 px-4 py-2 font-medium text-white no-underline hover:bg-indigo-700"
            >
              Start NEET 2025
            </Link>
          )}
          {!loading && profileLoading && (
            <span className="text-sm text-slate-400">Checking admin access…</span>
          )}
          {!loading && !profileLoading && isAdmin && (
            <Link href="/admin/review" className="rounded border px-4 py-2 no-underline hover:bg-slate-50">
              Admin Review
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
