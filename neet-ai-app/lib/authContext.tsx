"use client";

// #genai - Auth context: session + profile (is_admin). Profile loaded via /api/profile to avoid client RLS/deadlocks.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase";

interface Profile {
  id: string;
  email: string;
  is_admin: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileLoading: boolean;
  signUp: (
    email: string,
    password: string,
    emailRedirectTo?: string
  ) => Promise<{ error: string | null; sessionCreated: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const profileFetchId = useRef(0);

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const loadProfile = useCallback(async () => {
    const fetchId = ++profileFetchId.current;
    setProfileLoading(true);
    try {
      const response = await fetch("/api/profile", { cache: "no-store" });
      if (fetchId !== profileFetchId.current) return;
      if (response.status === 401) {
        setProfile(null);
        return;
      }
      if (!response.ok) {
        setProfile(null);
        return;
      }
      const payload = (await response.json()) as { profile?: Profile };
      setProfile(payload.profile ?? null);
    } catch {
      if (fetchId === profileFetchId.current) setProfile(null);
    } finally {
      if (fetchId === profileFetchId.current) setProfileLoading(false);
    }
  }, []);

  const scheduleProfileLoad = useCallback(() => {
    // #genai - Defer off onAuthStateChange callback to avoid Supabase auth deadlock.
    queueMicrotask(() => {
      void loadProfile();
    });
  }, [loadProfile]);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
      if (data.session?.user) scheduleProfileLoad();
      else {
        setProfile(null);
        setProfileLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        scheduleProfileLoad();
      } else {
        profileFetchId.current += 1;
        setProfile(null);
        setProfileLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase, scheduleProfileLoad]);

  async function signUp(email: string, password: string, emailRedirectTo?: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
    return {
      error: error?.message ?? null,
      sessionCreated: Boolean(data.session && data.user),
    };
  }

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) scheduleProfileLoad();
    return { error: error?.message ?? null };
  }

  async function signOut() {
    profileFetchId.current += 1;
    await supabase.auth.signOut();
    setProfile(null);
    setProfileLoading(false);
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        profileLoading,
        signUp,
        signIn,
        signOut,
        refreshProfile: loadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
