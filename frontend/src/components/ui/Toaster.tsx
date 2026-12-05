import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useToasts } from "@/lib/toast";

const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };
const colors = {
  success: "text-emerald-500",
  error: "text-red-500",
  info: "text-spark-400",
};

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = icons[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24 }}
              className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-ink-700 bg-ink-900 px-3.5 py-3 text-sm text-ink-100 shadow-soft"
            >
              <Icon className={`mt-0.5 size-4 shrink-0 ${colors[t.tone]}`} />
              {t.text}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
