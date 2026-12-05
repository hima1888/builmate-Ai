import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext } from "react";

export interface AuthState {
  session: Session | null;
  user: User | null;
  /** true until the stored session has been read on startup */
  loading: boolean;
  /** false when VITE_SUPABASE_* env vars are missing */
  configured: boolean;
}

export const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  loading: true,
  configured: false,
});

export const useAuth = () => useContext(AuthContext);
