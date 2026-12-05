import { motion } from "motion/react";
import { AlertTriangle, Check, Copy, FileText, Pencil, RefreshCw } from "lucide-react";
import { memo, useEffect, useRef, useState, type ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { LogoMark } from "@/components/brand/Logo";
import { fetchBlobUrl } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { Attachment, DisplayMessage } from "@/types/chat";
import { CodeBlock } from "./CodeBlock";
import { TypingIndicator } from "./TypingIndicator";

interface Props {
  message: DisplayMessage;
  /** Busy streaming: hide actions that start a new request. */
  busy?: boolean;
  canRegenerate?: boolean;
  onRegenerate?: () => void;
  onEdit?: (message: DisplayMessage, text: string) => void;
}

function Table(props: ComponentProps<"table">) {
  return (
    <div className="table-wrap">
      <table {...props} />
    </div>
  );
}

const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
      components={{
        pre: CodeBlock,
        table: Table,
        a: (p) => <a {...p} target="_blank" rel="noreferrer noopener" />,
      }}
    >
      {text}
    </ReactMarkdown>
  );
});

export function MessageBubble({ message, busy, canRegenerate, onRegenerate, onEdit }: Props) {
  const isUser = message.role === "user";
  const [editing, setEditing] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={cn("group flex w-full gap-3 sm:gap-4", isUser && "justify-end")}
    >
      {!isUser && <LogoMark className="mt-0.5 size-7 shrink-0" />}

      {isUser ? (
        <div className={cn("flex flex-col items-end gap-1.5", editing ? "w-full" : "max-w-[85%]")}>
          {!!message.attachments?.length && <Attachments items={message.attachments} />}
          {editing ? (
            <EditBox
              initial={message.content}
              onCancel={() => setEditing(false)}
              onSave={(text) => {
                setEditing(false);
                onEdit?.(message, text);
              }}
            />
          ) : (
            message.content && (
              <div className="rounded-3xl rounded-br-lg bg-ink-800 px-4 py-2.5 text-[15px] leading-7 break-words whitespace-pre-wrap text-ink-100">
                {message.content}
              </div>
            )
          )}
          {!editing && message.saved && (
            <div className="flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
              <CopyButton text={message.content} />
              {onEdit && !busy && (
                <ActionButton label="Edit message" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" />
                </ActionButton>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="min-w-0 flex-1">
          {message.error ? (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-600 dark:text-red-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{message.content}</span>
              {canRegenerate && onRegenerate && (
                <button
                  onClick={onRegenerate}
                  className="flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium hover:bg-red-500/15"
                >
                  <RefreshCw className="size-3" /> Retry
                </button>
              )}
            </div>
          ) : message.pending && !message.content ? (
            <TypingIndicator />
          ) : (
            <div className="prose-bm">
              <Markdown text={message.content} />
              {message.pending && (
                <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-spark-400" />
              )}
            </div>
          )}
          {!message.pending && !message.error && (
            <div className="mt-2 flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
              <CopyButton text={message.content} />
              {canRegenerate && onRegenerate && !busy && (
                <ActionButton label="Regenerate response" onClick={onRegenerate}>
                  <RefreshCw className="size-3.5" />
                </ActionButton>
              )}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

function EditBox({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text]);

  return (
    <div className="w-full rounded-3xl border border-ink-700 bg-ink-850 p-3">
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) onSave(text);
        }}
        className="block w-full resize-none bg-transparent px-1 text-[15px] leading-7 text-ink-100 focus:outline-none"
        aria-label="Edit message"
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          onClick={onCancel}
          className="rounded-full px-3.5 py-1.5 text-sm text-ink-300 hover:bg-ink-800"
        >
          Cancel
        </button>
        <button
          onClick={() => text.trim() && onSave(text)}
          disabled={!text.trim()}
          className="rounded-full bg-ink-100 px-3.5 py-1.5 text-sm font-medium text-ink-950 hover:opacity-85 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}

function Attachments({ items }: { items: Attachment[] }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {items.map((a) =>
        a.kind === "image" ? (
          <ImageThumb key={a.id} attachment={a} />
        ) : (
          <span
            key={a.id}
            className="flex max-w-[240px] items-center gap-2 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-ink-300"
          >
            <FileText className="size-4 shrink-0 text-spark-400" />
            <span className="truncate">{a.filename}</span>
          </span>
        ),
      )}
    </div>
  );
}

function ImageThumb({ attachment }: { attachment: Attachment }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revoked = false;
    let objectUrl: string | null = null;
    fetchBlobUrl(`/files/${attachment.id}/content`)
      .then((u) => {
        objectUrl = u;
        if (revoked) URL.revokeObjectURL(u);
        else setUrl(u);
      })
      .catch(() => setFailed(true));
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id]);

  if (failed || !url) {
    return (
      <span className="grid size-24 place-items-center rounded-xl border border-ink-700 bg-ink-850 px-2 text-center text-[11px] text-ink-400">
        {failed ? attachment.filename : "Loading…"}
      </span>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img
        src={url}
        alt={attachment.filename}
        className="max-h-48 max-w-[240px] rounded-xl border border-ink-700 object-cover"
      />
    </a>
  );
}

function ActionButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-md p-1.5 text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionButton
      label={copied ? "Copied" : "Copy"}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
    </ActionButton>
  );
}
