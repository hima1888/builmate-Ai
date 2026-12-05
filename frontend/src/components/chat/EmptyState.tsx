import { motion } from "motion/react";
import { ArrowUpRight, FolderKanban } from "lucide-react";
import { Link } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { MODES, MODE_BY_ID } from "@/features/modes";
import { cn } from "@/lib/cn";
import type { Mode } from "@/types/chat";

interface Props {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  onPick: (prompt: string) => void;
  name?: string;
  projectTitle?: string;
}

export function EmptyState({ mode, onModeChange, onPick, name, projectTitle }: Props) {
  const info = MODE_BY_ID[mode];

  return (
    <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 pt-16 pb-6 md:justify-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <LogoMark className="size-14" />
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="mt-5 text-center text-2xl font-semibold tracking-tight text-ink-50 sm:text-3xl"
      >
        {name ? `What are we building today, ${name}?` : "What are we building today?"}
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="mt-2 text-center text-ink-400"
      >
        Pick a tool, or just start typing.
      </motion.p>
      {projectTitle && (
        <p className="mt-3 flex items-center gap-1.5 rounded-full border border-ink-700 bg-ink-900 px-3 py-1 text-xs text-ink-300">
          <FolderKanban className="size-3.5 text-spark-400" />
          This chat will be saved to <span className="font-medium text-ink-50">{projectTitle}</span>
        </p>
      )}

      <div className="mt-7 flex max-w-3xl flex-wrap justify-center gap-2">
        {MODES.map((m, i) => (
          <motion.button
            key={m.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 + i * 0.025 }}
            onClick={() => onModeChange(m.id)}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition",
              m.id === mode
                ? "border-spark-400/50 bg-spark-400/10 text-spark-600 dark:text-spark-300"
                : "border-ink-700 bg-ink-900 text-ink-300 hover:border-ink-600 hover:text-ink-50",
            )}
          >
            <m.icon className="size-3.5" />
            {m.short}
          </motion.button>
        ))}
      </div>

      <motion.div
        key={mode}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mt-6 w-full max-w-2xl"
      >
        <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4 shadow-soft">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-spark-400/10 text-spark-400">
              <info.icon className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink-50">{info.label}</p>
              <p className="text-sm text-ink-400">{info.description}</p>
            </div>
            {info.page && (
              <Link
                to={info.page}
                className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-spark-400 hover:bg-ink-850"
              >
                Open page <ArrowUpRight className="size-3.5" />
              </Link>
            )}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {info.starters.map((s) => (
              <button
                key={s}
                onClick={() => onPick(s)}
                className="rounded-xl border border-ink-800 bg-ink-950/40 px-3.5 py-3 text-left text-sm leading-6 text-ink-300 transition hover:border-spark-400/40 hover:text-ink-50"
              >
                {s.trim()}
                {/[:\s]$/.test(s) && <span className="text-ink-400"> …</span>}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
