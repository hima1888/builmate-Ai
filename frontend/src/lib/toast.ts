import { create } from "zustand";

export type ToastTone = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  tone: ToastTone;
  text: string;
}

export const useToasts = create<{ toasts: ToastItem[] }>(() => ({ toasts: [] }));
let nextId = 1;

export function toast(text: string, tone: ToastTone = "info") {
  const id = nextId++;
  useToasts.setState((s) => ({ toasts: [...s.toasts, { id, tone, text }].slice(-4) }));
  setTimeout(
    () => useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    tone === "error" ? 6000 : 3500,
  );
}
