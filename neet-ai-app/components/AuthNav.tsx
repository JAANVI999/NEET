"use client";

// #genai - Global sign-in / sign-out control shown on main pages.
import { useState } from "react";
import { useAuth } from "@/lib/authContext";
import { AuthModal } from "@/components/AuthModal";

export function AuthNav() {
  const { user, profile, loading, profileLoading, signOut } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);

  if (loading) {
    return <span className="text-sm text-slate-400">…</span>;
  }

  if (!user) {
    return (
      <>
        {showAuthModal && (
          <AuthModal
            onSuccess={() => setShowAuthModal(false)}
            onClose={() => setShowAuthModal(false)}
          />
        )}
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Sign in
        </button>
      </>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm text-slate-600">
      <span className="max-w-[200px] truncate">{user.email}</span>
      {profileLoading ? (
        <span className="text-xs text-slate-400">·</span>
      ) : profile?.is_admin ? (
        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
          Admin
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => signOut()}
        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-red-200 hover:text-red-600"
      >
        Sign out
      </button>
    </div>
  );
}
