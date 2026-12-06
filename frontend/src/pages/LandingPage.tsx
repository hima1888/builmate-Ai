import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Download, Lock, Moon, Sparkles, Sun, Zap } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { useAuth } from "@/features/auth/authContext";
import { FEATURES } from "@/features/modes";
import { promptInstall, useCanInstall } from "@/lib/pwa";
import { applyTheme } from "@/lib/theme";

const STEPS = [
  { title: "Tell BuildMate your goal", text: "An idea, an error, a subject or a deadline." },
  { title: "Pick the right tool", text: "Ideas, code, debugging, docs, quizzes, roadmaps…" },
  { title: "Build with a mentor", text: "Streaming answers that remember your project context." },
];

export function LandingPage() {
  const { session } = useAuth();
  const [light, setLight] = useState(() => document.documentElement.classList.contains("light"));
  const cta = session ? "/dashboard" : "/signup";
  const canInstall = useCanInstall();

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-20 border-b border-ink-800/60 bg-ink-950/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Wordmark />
          <nav className="flex items-center gap-1 sm:gap-2">
            <a
              href="#features"
              className="hidden px-3 py-2 text-sm text-ink-300 hover:text-ink-50 sm:block"
            >
              Features
            </a>
            <a
              href="#how"
              className="hidden px-3 py-2 text-sm text-ink-300 hover:text-ink-50 sm:block"
            >
              How it works
            </a>
            <button
              onClick={() => {
                applyTheme(light ? "dark" : "light");
                setLight(!light);
              }}
              className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
              aria-label="Toggle theme"
            >
              {light ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </button>
            {canInstall && (
              <button
                onClick={() => void promptInstall()}
                className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-300 transition hover:bg-ink-800 hover:text-ink-50"
                aria-label="Install app"
              >
                <Download className="size-4" />
                <span className="hidden sm:inline">Install app</span>
              </button>
            )}
            {session ? (
              <Link
                to="/dashboard"
                className="rounded-xl bg-ink-100 px-4 py-2 text-sm font-medium text-ink-950 transition hover:opacity-90"
              >
                Open app
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-2 text-sm font-medium text-ink-300 hover:text-ink-50"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-xl bg-ink-100 px-4 py-2 text-sm font-medium text-ink-950 transition hover:opacity-90"
                >
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-48 left-1/2 size-[720px] -translate-x-1/2 rounded-full bg-spark-500/10 blur-3xl" />
        <div className="relative mx-auto max-w-4xl px-4 pt-20 pb-16 text-center sm:px-6 sm:pt-28">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto inline-flex items-center gap-2 rounded-full border border-ink-700 bg-ink-900/80 px-3 py-1 text-xs text-ink-300"
          >
            <Sparkles className="size-3.5 text-spark-400" />
            AI-powered student project mentor
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="mt-6 text-4xl font-bold tracking-tight text-ink-50 sm:text-6xl"
          >
            From idea to viva,{" "}
            <span className="bg-gradient-to-r from-spark-400 to-ember-500 bg-clip-text text-transparent">
              build it with a mentor
            </span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-ink-400"
          >
            BuildMate AI helps you find project ideas, learn programming, write and debug code,
            document your work, analyse PDFs and prepare for exams — all in one place.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <Link
              to={cta}
              className="group flex items-center gap-2 rounded-2xl bg-gradient-to-br from-spark-400 to-ember-500 px-6 py-3 font-semibold text-[#16120c] shadow-lg shadow-spark-500/20 transition hover:brightness-110"
            >
              {session ? "Go to dashboard" : "Start building — it's free"}
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            {!session && (
              <Link
                to="/login"
                className="rounded-2xl border border-ink-700 px-6 py-3 font-medium text-ink-100 transition hover:bg-ink-850"
              >
                I have an account
              </Link>
            )}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, type: "spring", stiffness: 120, damping: 20 }}
          className="relative mx-auto max-w-3xl px-4 pb-20 sm:px-6"
        >
          <ChatPreview />
        </motion.div>
      </section>

      <section id="features" className="border-t border-ink-800/60 bg-ink-900/40 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-ink-50">
            Nine tools for every stage of your project
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-ink-400">
            Each tool tells BuildMate how to help, so answers fit what you're doing right now.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ delay: (i % 3) * 0.06 }}
                className="rounded-2xl border border-ink-800 bg-ink-900 p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-spark-400/30"
              >
                <div className="grid size-10 place-items-center rounded-xl bg-spark-400/10 text-spark-400">
                  <f.icon className="size-5" />
                </div>
                <h3 className="mt-4 font-semibold text-ink-50">{f.label}</h3>
                <p className="mt-1.5 text-sm leading-6 text-ink-400">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-ink-50">
            How it works
          </h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="text-center">
                <div className="mx-auto grid size-10 place-items-center rounded-full border border-ink-700 font-semibold text-spark-400">
                  {i + 1}
                </div>
                <h3 className="mt-4 font-semibold text-ink-50">{s.title}</h3>
                <p className="mt-1.5 text-sm text-ink-400">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Lock, text: "Private by default: only you can see your chats and files." },
              { icon: Zap, text: "Streaming answers powered by Google Gemini." },
              { icon: CheckCircle2, text: "Saved history, projects, quizzes and roadmaps." },
            ].map((x) => (
              <div
                key={x.text}
                className="flex items-start gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-300"
              >
                <x.icon className="mt-0.5 size-4 shrink-0 text-spark-400" />
                {x.text}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 pb-20 sm:px-6">
        <div className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-ink-800 bg-ink-900 px-6 py-14 text-center shadow-soft">
          <div className="pointer-events-none absolute -bottom-32 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-ember-500/10 blur-3xl" />
          <LogoMark className="relative mx-auto size-12" />
          <h2 className="relative mt-5 text-3xl font-semibold tracking-tight text-ink-50">
            Ready to build something great?
          </h2>
          <Link
            to={cta}
            className="relative mt-7 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-br from-spark-400 to-ember-500 px-6 py-3 font-semibold text-[#16120c] transition hover:brightness-110"
          >
            {session ? "Open BuildMate" : "Create your free account"}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-ink-800/60 py-8 text-center text-sm text-ink-400">
        © {new Date().getFullYear()} BuildMate AI · Built for students
      </footer>
    </div>
  );
}

function ChatPreview() {
  return (
    <div className="rounded-3xl border border-ink-800 bg-ink-900 p-4 shadow-2xl sm:p-6">
      <div className="flex items-center gap-1.5 pb-4">
        <span className="size-2.5 rounded-full bg-red-400/70" />
        <span className="size-2.5 rounded-full bg-amber-400/70" />
        <span className="size-2.5 rounded-full bg-emerald-400/70" />
      </div>
      <div className="space-y-5 text-left">
        <div className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-ink-800 px-4 py-2.5 text-sm text-ink-100">
          Suggest a final-year project using Python and IoT.
        </div>
        <div className="flex gap-3">
          <LogoMark className="size-7 shrink-0" />
          <div className="space-y-2 text-sm leading-6 text-ink-300">
            <p className="font-semibold text-ink-50">Smart Irrigation with Soil Sensors</p>
            <p>
              <span className="text-ink-50">Objective:</span> cut water use by watering only when
              soil moisture drops below a threshold.
            </p>
            <p>
              <span className="text-ink-50">Stack:</span> ESP32 · MQTT · FastAPI · React dashboard
            </p>
            <div className="mt-2 overflow-hidden rounded-xl border border-code-border bg-code-bg font-mono text-[12px] leading-5 text-[#e6e9ef]">
              <div className="border-b border-code-border bg-code-bar px-3 py-1 text-[#8a93a8]">
                python
              </div>
              <pre className="overflow-x-auto p-3">
                <span className="text-[#ff7b72]">if</span> moisture {"<"} THRESHOLD:{"\n"}
                {"    "}pump.on(){"  "}
                <span className="text-[#8b949e]"># water for 30 s</span>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
