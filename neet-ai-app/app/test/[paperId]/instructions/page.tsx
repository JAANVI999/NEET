// #genai - Exam instructions page.
import Link from "next/link";

type Props = {
  params: Promise<{ paperId: string }>;
};

export default async function InstructionsPage({ params }: Props) {
  const { paperId } = await params;
  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="rounded border bg-white p-6">
        <h1 className="text-2xl font-bold">Exam Instructions</h1>
        <ul className="mt-4 list-disc space-y-2 pl-6 text-sm text-slate-700">
          <li>Total duration is 200 minutes. Exam auto-submits at timer zero.</li>
          <li>Each correct answer gives +4, each wrong answer gives -1.</li>
          <li>Use Mark for Review when unsure; answer can still be saved.</li>
          <li>Your progress is auto-saved in this browser.</li>
        </ul>
        <div className="mt-6">
          <Link
            href={`/test/${paperId}`}
            className="rounded bg-indigo-600 px-4 py-2 font-medium text-white no-underline hover:bg-indigo-700"
          >
            I am ready to begin
          </Link>
        </div>
      </div>
    </main>
  );
}
