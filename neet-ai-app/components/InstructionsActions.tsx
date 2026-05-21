"use client";

// #genai - Anyone can start the exam; Quick Test Fill is admin-only. Beginning clears any prior attempt.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/authContext";
import { TestFillButton } from "@/components/TestFillButton";
import { clearAttempt } from "@/lib/localAttempt";

export function InstructionsActions({ paperId }: { paperId: string }) {
  const router = useRouter();
  const { profile, profileLoading } = useAuth();
  const isAdmin = profile?.is_admin === true;

  function startFreshAttempt() {
    clearAttempt(paperId);
    router.push(`/test/${paperId}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={startFreshAttempt}
        className="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
      >
        I am ready to begin
      </button>
      {profileLoading && (
        <span className="text-sm text-slate-400">Checking admin tools…</span>
      )}
      {!profileLoading && isAdmin && <TestFillButton paperId={paperId} />}
    </div>
  );
}
