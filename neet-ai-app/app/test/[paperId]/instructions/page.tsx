// #genai - Exam instructions page.
import Link from "next/link";
import { AuthNav } from "@/components/AuthNav";
import { InstructionsActions } from "@/components/InstructionsActions";

type Props = {
  params: Promise<{ paperId: string }>;
};

export default async function InstructionsPage({ params }: Props) {
  const { paperId } = await params;
  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href="/" className="text-sm text-indigo-600 no-underline hover:underline">
          ← Back to home
        </Link>
        <AuthNav />
      </div>
      <div className="rounded border bg-white p-6">
        <h1 className="text-2xl font-bold">Exam Instructions</h1>
        <ul className="mt-4 list-disc space-y-2 pl-6 text-sm text-slate-700">
          <li>Total duration is 200 minutes. Exam auto-submits at timer zero.</li>
          <li>Each correct answer gives +4, each wrong answer gives -1.</li>
          <li>Use Mark for Review when unsure; answer can still be saved.</li>
          <li>Progress auto-saves while you take the test (refresh is OK). Starting again from this page clears your previous attempt.</li>
        </ul>
        <div className="mt-6">
          <InstructionsActions paperId={paperId} />
        </div>
      </div>
    </main>
  );
}
