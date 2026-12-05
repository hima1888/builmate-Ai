import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  FileText,
  ImageIcon,
  Loader2,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ClipboardEvent,
  type Ref,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { MODES, MODE_BY_ID } from "@/features/modes";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { uploadFile } from "@/services/workspace";
import type { Attachment, Mode } from "@/types/chat";

const ACCEPT =
  ".pdf,.docx,.txt,.md,.csv,.json,.py,.java,.c,.h,.cpp,.hpp,.cs,.js,.jsx,.ts,.tsx,.html,.css,.sql,.go,.rs,.kt,.php,.rb,.sh,.xml,.yaml,.yml,.png,.jpg,.jpeg,.gif,.webp";
const MAX_ATTACHMENTS = 5;

interface Uploading {
  key: string;
  name: string;
  isImage: boolean;
}

export interface ComposerHandle {
  /** Use a starter prompt: complete ones are sent with any attached files, open-ended ones
   * (ending in ":" or a space) are placed in the box to finish. */
  applyStarter: (text: string) => void;
}

interface ComposerProps {
  handleRef?: Ref<ComposerHandle>;
  onSend: (text: string, attachments: Attachment[]) => void;
  onStop: () => void;
  isStreaming: boolean;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  projectId?: string;
  autoFocusKey?: string | null;
  /** Starting text (e.g. from a starter card). Remount with a new `key` to apply new text. */
  initialValue?: string;
  sendOnEnter?: boolean;
}

export function Composer({
  handleRef,
  onSend,
  onStop,
  isStreaming,
  mode,
  onModeChange,
  projectId,
  autoFocusKey,
  initialValue = "",
  sendOnEnter = true,
}: ComposerProps) {
  const [value, setValue] = useState(initialValue);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState<Uploading[]>([]);
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const info = MODE_BY_ID[mode];

  // Focus with the caret at the end whenever the chat changes or the box is remounted.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocusKey]);

  // Grow with content, up to a limit.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [value]);

  // "/" focuses the message box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey) return;
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable=true]")
      )
        return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const addFiles = async (files: File[]) => {
    const room = MAX_ATTACHMENTS - attachments.length - uploading.length;
    if (files.length > room) toast(`You can attach up to ${MAX_ATTACHMENTS} files.`, "error");
    for (const file of files.slice(0, Math.max(0, room))) {
      const key = `${file.name}-${crypto.randomUUID()}`;
      setUploading((u) => [
        ...u,
        { key, name: file.name, isImage: file.type.startsWith("image/") },
      ]);
      try {
        const up = await uploadFile(file, projectId);
        setAttachments((a) => [...a, { id: up.id, filename: up.filename, kind: up.kind }]);
        if (up.warning) toast(`${up.filename}: ${up.warning}`, "info");
      } catch (err) {
        toast(`${file.name}: ${err instanceof Error ? err.message : "upload failed"}`, "error");
      } finally {
        setUploading((u) => u.filter((x) => x.key !== key));
      }
    }
  };

  const busyUploading = uploading.length > 0;
  const canSend = (value.trim().length > 0 || attachments.length > 0) && !busyUploading;

  const submit = () => {
    if (!canSend || isStreaming) return;
    onSend(value, attachments);
    setValue("");
    setAttachments([]);
  };

  useImperativeHandle(
    handleRef,
    () => ({
      applyStarter: (text: string) => {
        const openEnded = /[:\s]$/.test(text);
        if (openEnded || busyUploading || isStreaming) {
          setValue(text);
          requestAnimationFrame(() => {
            const el = ref.current;
            el?.focus();
            el?.setSelectionRange(el.value.length, el.value.length);
          });
          return;
        }
        onSend(text, attachments);
        setValue("");
        setAttachments([]);
      },
    }),
    [attachments, busyUploading, isStreaming, onSend],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape" && isStreaming) {
      e.preventDefault();
      onStop();
      return;
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const send = sendOnEnter ? !e.shiftKey : e.ctrlKey || e.metaKey;
    if (send) {
      e.preventDefault();
      submit();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files);
    if (files.length) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void addFiles(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "rounded-[26px] border bg-ink-900 p-2 shadow-soft transition focus-within:border-spark-400/50",
          dragging ? "border-spark-400 bg-spark-400/5" : "border-ink-700",
        )}
      >
        <AnimatePresence initial={false}>
          {(attachments.length > 0 || uploading.length > 0) && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex flex-wrap gap-2 overflow-hidden px-2 pt-1 pb-2"
            >
              {attachments.map((a) => (
                <span
                  key={a.id}
                  className="flex max-w-[220px] items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-850 py-1 pr-1 pl-2 text-xs text-ink-300"
                >
                  {a.kind === "image" ? (
                    <ImageIcon className="size-3.5 shrink-0 text-sky-500" />
                  ) : (
                    <FileText className="size-3.5 shrink-0 text-spark-400" />
                  )}
                  <span className="truncate">{a.filename}</span>
                  <button
                    onClick={() => setAttachments((list) => list.filter((x) => x.id !== a.id))}
                    className="rounded p-0.5 text-ink-400 hover:bg-ink-700 hover:text-ink-50"
                    aria-label={`Remove ${a.filename}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              {uploading.map((u) => (
                <span
                  key={u.key}
                  className="flex max-w-[220px] items-center gap-1.5 rounded-lg border border-dashed border-ink-700 px-2 py-1 text-xs text-ink-400"
                >
                  <Loader2 className="size-3.5 shrink-0 animate-spin" />
                  <span className="truncate">{u.name}</span>
                </span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={dragging ? "Drop files to attach…" : info.placeholder}
          aria-label="Message"
          className="block max-h-[240px] w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-6 text-ink-100 placeholder:text-ink-400 focus:outline-none"
        />

        <div className="flex items-center gap-1.5 pt-1">
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileInput.current?.click()}
            className="grid size-9 place-items-center rounded-full text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
            aria-label="Attach files"
            title="Attach PDF, DOCX, TXT, code or images"
          >
            <Paperclip className="size-[18px]" />
          </button>
          <ModePicker mode={mode} onChange={onModeChange} />
          <div className="flex-1" />
          {isStreaming ? (
            <button
              onClick={onStop}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-950 transition hover:opacity-85"
              aria-label="Stop generating"
              title="Stop (Esc)"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-full transition",
                canSend
                  ? "bg-gradient-to-br from-spark-400 to-ember-500 text-[#16120c] hover:brightness-110"
                  : "bg-ink-800 text-ink-400",
              )}
              aria-label="Send message"
              title={sendOnEnter ? "Send (Enter)" : "Send (Ctrl+Enter)"}
            >
              <ArrowUp className="size-[18px]" strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 hidden text-center text-xs text-ink-400 sm:block">
        BuildMate can make mistakes. Double-check important details with your instructor.
      </p>
    </div>
  );
}

function ModePicker({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const info = MODE_BY_ID[mode];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition",
          mode === "general"
            ? "border-ink-700 text-ink-300 hover:bg-ink-800"
            : "border-spark-400/40 bg-spark-400/10 text-spark-600 dark:text-spark-300",
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <info.icon className="size-4" />
        <span className="max-[380px]:hidden">{info.short}</span>
        <ChevronDown className="size-3.5 opacity-70" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute bottom-full left-0 z-30 mb-2 max-h-[60vh] w-72 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
          >
            {MODES.map((m) => (
              <li key={m.id}>
                <button
                  role="option"
                  aria-selected={m.id === mode}
                  onClick={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-ink-850",
                    m.id === mode && "bg-ink-850",
                  )}
                >
                  <m.icon className="mt-0.5 size-4 shrink-0 text-spark-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink-50">{m.label}</span>
                    <span className="block text-xs leading-5 text-ink-400">{m.description}</span>
                  </span>
                  {m.id === mode && <Check className="mt-0.5 size-4 text-spark-400" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
