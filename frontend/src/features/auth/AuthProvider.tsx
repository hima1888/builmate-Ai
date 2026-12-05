import type { Session } from "@supabase/supabase-js";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { queryClient } from "@/lib/queryClient";
import { supabase } from "@/lib/supabase";
import { useChatStore } from "@/features/chat/chatStore";
import { AuthContext } from "./authContext";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabase !== null);

  useEffect(() => {
    if (!supabase) return;
    let lastUserId: string | undefined;

    // Fires INITIAL_SESSION on subscribe, then on every sign-in/out and token refresh.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const nextUserId = next?.user.id;
      if (nextUserId !== lastUserId) {
        // Different (or no) user: drop everything cached for the previous one.
        useChatStore.getState().reset();
        queryClient.clear();
        lastUserId = nextUserId;
      }
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, loading, configured: supabase !== null }),
    [session, loading],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
