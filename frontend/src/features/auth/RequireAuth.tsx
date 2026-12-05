import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { useAuth } from "./authContext";

export function FullScreenLoader() {
  return (
    <div className="flex h-full items-center justify-center">
      <LogoMark className="size-10 animate-pulse" />
    </div>
  );
}

export function SetupNotice() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-ink-800 bg-ink-900 p-6">
        <LogoMark />
        <h1 className="mt-4 text-lg font-semibold text-ink-50">Connect Supabase to continue</h1>
        <p className="mt-2 text-sm leading-6 text-ink-300">
          Copy <code className="text-spark-300">frontend/.env.example</code> to{" "}
          <code className="text-spark-300">.env.local</code>, set{" "}
          <code className="text-spark-300">VITE_SUPABASE_URL</code> and{" "}
          <code className="text-spark-300">VITE_SUPABASE_PUBLISHABLE_KEY</code>, then restart{" "}
          <code className="text-spark-300">npm run dev</code>.
        </p>
      </div>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading, configured } = useAuth();
  const location = useLocation();

  if (!configured) return <SetupNotice />;
  if (loading) return <FullScreenLoader />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
