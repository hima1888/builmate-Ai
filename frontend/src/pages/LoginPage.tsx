import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, KeyRound, Loader2, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { ErrorNote, Field, Input } from "@/components/ui";
import { useAuth } from "@/features/auth/authContext";
import { FullScreenLoader, SetupNotice } from "@/features/auth/RequireAuth";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";

/** Friendlier wording for the most common Supabase auth errors. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Wrong email or password.";
  if (m.includes("email not confirmed"))
    return "Please confirm your email first. Check your inbox for the link.";
  if (m.includes("user already registered")) return "An account with this email already exists.";
  if (m.includes("rate limit")) return "Too many attempts. Please wait a minute and try again.";
  if (m.includes("failed to fetch")) return "Can't reach Supabase. Check your connection.";
  return message;
}

function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-spark-500/10 blur-3xl" />
      <Link
        to="/"
        className="absolute top-5 left-5 flex items-center gap-1.5 text-sm text-ink-400 transition hover:text-ink-50"
      >
        <ArrowLeft className="size-4" /> Home
      </Link>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="relative w-full max-w-sm"
      >
        <div className="flex flex-col items-center text-center">
          <LogoMark className="size-12" />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink-50">{title}</h1>
          <p className="mt-2 text-sm text-ink-400">{subtitle}</p>
        </div>
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-ink-400">{footer}</div>}
      </motion.div>
    </div>
  );
}

function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-spark-400 to-ember-500 px-4 py-2.5 text-sm font-semibold text-[#16120c] transition hover:brightness-110 disabled:opacity-60"
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <>
          {children}
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

function GoogleButton({ onError }: { onError: (msg: string) => void }) {
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          const { error } = await supabase!.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/dashboard` },
          });
          if (error) onError(friendly(error.message));
        }}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-ink-700 bg-ink-900 px-4 py-2.5 text-sm font-medium text-ink-100 transition hover:border-ink-600 hover:bg-ink-850"
      >
        <GoogleIcon />
        Continue with Google
      </button>
      <div className="my-6 flex items-center gap-3 text-xs text-ink-400">
        <span className="h-px flex-1 bg-ink-800" />
        or with email
        <span className="h-px flex-1 bg-ink-800" />
      </div>
    </>
  );
}

/** Shared guard: config missing → setup notice; already signed in → into the app. */
function useAuthGate(): ReactNode | null {
  const { session, loading, configured } = useAuth();
  const location = useLocation();
  if (!configured || !supabase) return <SetupNotice />;
  if (loading) return <FullScreenLoader />;
  if (session) {
    const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";
    return <Navigate to={from} replace />;
  }
  return null;
}

// ---------------------------------------------------------------- Login

export function LoginPage() {
  const gate = useAuthGate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (gate) return gate;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError(friendly(error.message));
  };

  return (
    <AuthCard
      title="Welcome back, builder"
      subtitle="Sign in to continue with your projects."
      footer={
        <>
          New to BuildMate?{" "}
          <Link to="/signup" className="font-medium text-spark-400 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton onError={setError} />
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email">
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field
          label="Password"
          hint={
            <Link to="/forgot-password" className="text-spark-400 hover:underline">
              Forgot password?
            </Link>
          }
        >
          <Input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </form>
    </AuthCard>
  );
}

// ---------------------------------------------------------------- Signup

export function SignupPage() {
  const gate = useAuthGate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  if (gate) return gate;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords don't match.");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    setError(null);
    const { data, error } = await supabase!.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { display_name: name.trim() },
      },
    });
    setBusy(false);
    if (error) setError(friendly(error.message));
    // With email confirmation on there's no session until the link is clicked.
    else if (!data.session) setSent(true);
  };

  return (
    <AuthCard
      title="Create your BuildMate account"
      subtitle="Your AI mentor for ideas, code, docs and exams."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-spark-400 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <AnimatePresence mode="wait">
        {sent ? (
          <motion.div
            key="sent"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-2xl border border-ink-800 bg-ink-900 p-6 text-center"
          >
            <MailCheck className="mx-auto size-8 text-spark-400" />
            <p className="mt-3 font-medium text-ink-50">Check your inbox</p>
            <p className="mt-1 text-sm text-ink-400">
              We sent a confirmation link to <span className="text-ink-100">{email}</span>. Open it
              to finish creating your account.
            </p>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <GoogleButton onError={setError} />
            <form onSubmit={submit} className="space-y-3">
              <Field label="Your name">
                <Input
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Field label="Password" hint="8+ characters">
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Field label="Confirm password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
              {error && <ErrorNote>{error}</ErrorNote>}
              <SubmitButton busy={busy}>Create account</SubmitButton>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthCard>
  );
}

// ---------------------------------------------------------------- Forgot password

export function ForgotPasswordPage() {
  const gate = useAuthGate();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  if (gate) return gate;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase!.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) setError(friendly(error.message));
    else setSent(true);
  };

  return (
    <AuthCard
      title="Reset your password"
      subtitle="We'll email you a link to choose a new one."
      footer={
        <Link to="/login" className="font-medium text-spark-400 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-ink-800 bg-ink-900 p-6 text-center">
          <MailCheck className="mx-auto size-8 text-spark-400" />
          <p className="mt-3 font-medium text-ink-50">Check your inbox</p>
          <p className="mt-1 text-sm text-ink-400">
            If an account exists for <span className="text-ink-100">{email}</span>, a reset link is
            on its way.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Email">
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {error && <ErrorNote>{error}</ErrorNote>}
          <SubmitButton busy={busy}>Send reset link</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}

// ---------------------------------------------------------------- Reset password (from email link)

export function ResetPasswordPage() {
  const { session, loading, configured } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waited, setWaited] = useState(false);

  // The recovery link signs the user in; give supabase-js a moment to read it from the URL.
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  if (!configured || !supabase) return <SetupNotice />;
  if (loading || (!session && !waited)) return <FullScreenLoader />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords don't match.");
    if (password.length < 8) return setError("Use at least 8 characters.");
    setBusy(true);
    setError(null);
    const { error } = await supabase!.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(friendly(error.message));
    else {
      toast("Password updated.", "success");
      navigate("/dashboard", { replace: true });
    }
  };

  return (
    <AuthCard title="Choose a new password" subtitle="Pick something you haven't used before.">
      {!session ? (
        <div className="rounded-2xl border border-ink-800 bg-ink-900 p-6 text-center">
          <KeyRound className="mx-auto size-8 text-spark-400" />
          <p className="mt-3 font-medium text-ink-50">This reset link is invalid or expired</p>
          <Link
            to="/forgot-password"
            className="mt-3 inline-block text-sm text-spark-400 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="New password" hint="8+ characters">
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm new password">
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          {error && <ErrorNote>{error}</ErrorNote>}
          <SubmitButton busy={busy}>Update password</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.8 2.4 2.6 6.6 2.6 11.9S6.8 21.4 12 21.4c6.9 0 9.2-4.8 9.2-7.3 0-.5-.05-.9-.13-1.3H12z"
      />
    </svg>
  );
}
