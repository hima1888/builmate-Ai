import { KeyRound, LogOut, Monitor, Moon, Settings, Sun, Zap } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Card,
  CenteredSpinner,
  ErrorNote,
  Field,
  Input,
  Page,
  PageHeader,
  Select,
} from "@/components/ui";
import { useAuth } from "@/features/auth/authContext";
import { cn } from "@/lib/cn";
import { signOut, supabase } from "@/lib/supabase";
import { applyTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { useMe, useUpdateSettings, useUsage } from "@/services/workspace";
import type { Theme, UserSettings } from "@/types/workspace";

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: "dark", label: "Dark", icon: Moon },
  { id: "light", label: "Light", icon: Sun },
  { id: "system", label: "System", icon: Monitor },
];

const LANGUAGES = [
  "English",
  "Hindi",
  "Telugu",
  "Tamil",
  "Kannada",
  "Marathi",
  "Bengali",
  "Spanish",
  "French",
];

export function SettingsPage() {
  const { data: me, isLoading, error } = useMe();
  return (
    <Page>
      <PageHeader
        icon={<Settings className="size-5" />}
        title="Settings"
        description="Appearance, how BuildMate answers, your account and usage."
      />
      <div className="mt-8 space-y-5">
        {isLoading ? (
          <CenteredSpinner />
        ) : error || !me ? (
          <ErrorNote>Couldn't load settings: {error?.message}</ErrorNote>
        ) : (
          <Preferences settings={me.settings} />
        )}
        <UsageCard />
        <AccountCard />
      </div>
    </Page>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-ink-50">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-ink-400">{description}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function Preferences({ settings }: { settings: UserSettings }) {
  const update = useUpdateSettings();
  const save = (patch: Partial<UserSettings>) =>
    update.mutate(patch, {
      onSuccess: () => toast("Saved.", "success"),
      onError: (e) => toast(e.message, "error"),
    });

  return (
    <>
      <Section title="Appearance">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={settings.theme === t.id}
              onClick={() => {
                applyTheme(t.id);
                save({ theme: t.id });
              }}
              className={cn(
                "flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm transition",
                settings.theme === t.id
                  ? "border-spark-400/60 bg-spark-400/10 text-ink-50"
                  : "border-ink-700 text-ink-300 hover:border-ink-600 hover:bg-ink-850",
              )}
            >
              <t.icon className="size-5" />
              {t.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="AI responses" description="Applied to every chat, quiz and roadmap.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Answer length">
            <Select
              value={settings.response_length}
              onChange={(e) =>
                save({ response_length: e.target.value as UserSettings["response_length"] })
              }
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </Select>
          </Field>
          <Field label="Explanation level">
            <Select
              value={settings.explanation_level}
              onChange={(e) =>
                save({ explanation_level: e.target.value as UserSettings["explanation_level"] })
              }
            >
              <option value="beginner">Beginner: simple words, more examples</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced: technical and brief</option>
            </Select>
          </Field>
          <Field label="Reply language">
            <Select
              value={settings.preferred_language}
              onChange={(e) => save({ preferred_language: e.target.value })}
            >
              <option value="">Same language as my message</option>
              {[...new Set([settings.preferred_language, ...LANGUAGES])]
                .filter(Boolean)
                .map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Send messages with">
            <Select
              value={settings.send_on_enter ? "enter" : "ctrl"}
              onChange={(e) => save({ send_on_enter: e.target.value === "enter" })}
            >
              <option value="enter">Enter (Shift+Enter for new line)</option>
              <option value="ctrl">Ctrl+Enter (Enter for new line)</option>
            </Select>
          </Field>
        </div>
      </Section>
    </>
  );
}

function UsageCard() {
  const { data } = useUsage(14);
  const features = Object.entries(data?.by_feature ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <Section
      title="Usage · last 14 days"
      description="AI requests and tokens used by your account."
    >
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Requests" value={data?.total_requests} />
        <Stat label="Input tokens" value={data?.total_input_tokens} />
        <Stat label="Output tokens" value={data?.total_output_tokens} />
      </div>
      {features.length > 0 && (
        <ul className="mt-4 divide-y divide-ink-800 text-sm">
          {features.map(([f, n]) => (
            <li key={f} className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2 text-ink-300">
                <Zap className="size-3.5 text-spark-400" />
                {f.replace("chat:", "chat · ")}
              </span>
              <span className="font-medium text-ink-50">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-xl border border-ink-800 p-3">
      <p className="text-xs text-ink-400">{label}</p>
      <p className="mt-1 text-xl font-semibold text-ink-50">{value?.toLocaleString() ?? "—"}</p>
    </div>
  );
}

function AccountCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const isEmailUser = user?.app_metadata?.provider === "email";

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (password !== confirm) return setErr("Passwords don't match.");
    if (!supabase) return setErr("Sign-in is not configured.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(error.message);
    setPassword("");
    setConfirm("");
    toast("Password updated.", "success");
  };

  return (
    <Section title="Account" description={user?.email ?? undefined}>
      {isEmailUser && (
        <form onSubmit={changePassword} className="space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-medium text-ink-100">
            <KeyRound className="size-4 text-spark-400" /> Change password
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password">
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
          </div>
          {err && <ErrorNote>{err}</ErrorNote>}
          <Button type="submit" loading={busy}>
            Update password
          </Button>
        </form>
      )}
      <div className={cn(isEmailUser && "mt-6 border-t border-ink-800 pt-5")}>
        <Button
          variant="danger"
          onClick={async () => {
            await signOut();
            navigate("/login", { replace: true });
          }}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </div>
    </Section>
  );
}
