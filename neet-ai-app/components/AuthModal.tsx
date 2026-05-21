"use client";

// #genai - Modal for email/password sign-up and sign-in, used to gate AI analysis.
import { useState, type FormEvent } from "react";
import { useAuth } from "@/lib/authContext";

interface AuthModalProps {
  onSuccess: () => void;
  onClose: () => void;
}

export function AuthModal({ onSuccess, onClose }: AuthModalProps) {
  const { signUp, signIn } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (mode === "signup") {
      // #genai - Keep email confirmation (if needed) returning to the same page.
      const { error: err, sessionCreated } = await signUp(
        email,
        password,
        window.location.href
      );
      if (err) {
        setError(err);
      } else if (sessionCreated) {
        onSuccess();
      } else {
        setSuccessMessage(
          "Account created! Check your email to confirm, then sign in below."
        );
        setMode("signin");
      }
    } else {
      const { error: err } = await signIn(email, password);
      if (err) {
        setError(err);
      } else {
        onSuccess();
      }
    }
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-slate-600"
          aria-label="Close"
        >
          ✕
        </button>

        <div className="mb-1 text-xl font-bold text-slate-800">
          {mode === "signup" ? "Create an account" : "Sign in"}
        </div>
        <p className="mb-5 text-sm text-slate-500">
          {mode === "signup"
            ? "Sign up with your email to unlock your personalised AI analysis report."
            : "Welcome back — sign in to access your analysis report."}
        </p>

        {successMessage && (
          <div className="mb-4 rounded bg-green-50 p-3 text-sm text-green-700">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              placeholder="Min. 6 characters"
            />
          </div>

          {error && <p className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="font-medium text-indigo-600 hover:underline"
                onClick={() => { setMode("signin"); setError(""); }}
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              No account yet?{" "}
              <button
                type="button"
                className="font-medium text-indigo-600 hover:underline"
                onClick={() => { setMode("signup"); setError(""); }}
              >
                Sign up
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
