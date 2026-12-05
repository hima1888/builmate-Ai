import {
  Check,
  FolderInput,
  History,
  MessageSquare,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Badge,
  Button,
  CenteredSpinner,
  EmptyBlock,
  ErrorNote,
  Field,
  Modal,
  Page,
  PageHeader,
  Select,
} from "@/components/ui";
import {
  useConversationSearch,
  useDeleteConversation,
  useMoveConversation,
  useRenameConversation,
} from "@/features/conversations/api";
import { MODE_BY_ID } from "@/features/modes";
import { dateGroup, timeAgo } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useProjects } from "@/services/workspace";
import type { ConversationSummary } from "@/types/chat";

export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [projectFilter, setProjectFilter] = useState("");
  const { data, isLoading, isFetching, error } = useConversationSearch(
    q,
    projectFilter || undefined,
  );
  const { data: projects } = useProjects();
  const [moving, setMoving] = useState<ConversationSummary | null>(null);

  // Debounce typing into the ?q= search param.
  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() !== q) setParams(text.trim() ? { q: text.trim() } : {}, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [text, q, setParams]);

  const groups = useMemo(() => {
    const out: { label: string; items: ConversationSummary[] }[] = [];
    for (const c of data ?? []) {
      const label = dateGroup(c.updated_at);
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(c);
      else out.push({ label, items: [c] });
    }
    return out;
  }, [data]);

  const projectName = (id: string | null) => projects?.find((p) => p.id === id)?.title;

  return (
    <Page>
      <PageHeader
        icon={<History className="size-5" />}
        title="Chat history"
        description="Search every conversation by title or message text."
      />

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search chats"
            className="w-full rounded-xl border border-ink-700 bg-ink-900 py-2.5 pr-9 pl-10 text-sm text-ink-100 placeholder:text-ink-400 focus:border-spark-400/60 focus:ring-2 focus:ring-spark-400/15 focus:outline-none"
          />
          {text && (
            <button
              onClick={() => setText("")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-50"
              aria-label="Clear search"
            >
              <X className="size-4" />
            </button>
          )}
        </label>
        <Select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="sm:w-56"
          aria-label="Filter by project"
        >
          <option value="">All projects</option>
          {projects?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-6">
        {isLoading ? (
          <CenteredSpinner />
        ) : error ? (
          <ErrorNote>Couldn't load chats: {error.message}</ErrorNote>
        ) : groups.length === 0 ? (
          <EmptyBlock
            icon={<MessageSquare className="size-6" />}
            title={q ? `No chats match "${q}"` : "No chats yet"}
            text={
              q ? "Try a different word." : "Your conversations with BuildMate will be listed here."
            }
            action={
              !q && (
                <Link to="/chat">
                  <Button variant="primary">Start a chat</Button>
                </Link>
              )
            }
          />
        ) : (
          <div className={isFetching ? "opacity-70 transition" : "transition"}>
            {groups.map((g) => (
              <section key={g.label} className="mb-6">
                <h2 className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                  {g.label}
                </h2>
                <ul className="divide-y divide-ink-800 overflow-hidden rounded-2xl border border-ink-800 bg-ink-900 shadow-soft">
                  {g.items.map((c) => (
                    <HistoryRow
                      key={c.id}
                      c={c}
                      project={projectName(c.project_id)}
                      onMove={() => setMoving(c)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {moving && (
        <MoveModal key={moving.id} conversation={moving} onClose={() => setMoving(null)} />
      )}
    </Page>
  );
}

function HistoryRow({
  c,
  project,
  onMove,
}: {
  c: ConversationSummary;
  project?: string;
  onMove: () => void;
}) {
  const rename = useRenameConversation();
  const del = useDeleteConversation();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(c.title);
  const mode = MODE_BY_ID[c.mode];
  const Icon = mode?.icon ?? MessageSquare;

  const save = () => {
    const t = title.trim();
    setEditing(false);
    if (t && t !== c.title) {
      rename.mutate({ id: c.id, title: t }, { onError: (e) => toast(e.message, "error") });
    } else setTitle(c.title);
  };

  return (
    <li className="group flex items-center gap-3 px-4 py-3 transition hover:bg-ink-850">
      <Icon className="size-4 shrink-0 text-ink-400" />
      {editing ? (
        <form
          className="flex flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            autoFocus
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setTitle(c.title);
                setEditing(false);
              }
            }}
            onBlur={save}
            aria-label="Chat title"
            className="flex-1 rounded-lg border border-ink-700 bg-ink-950 px-2 py-1 text-sm text-ink-100 focus:border-spark-400/60 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded p-1 text-ink-400 hover:text-ink-50"
            aria-label="Save title"
          >
            <Check className="size-4" />
          </button>
        </form>
      ) : (
        <Link to={`/chat/${c.id}`} className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink-100">{c.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {mode && c.mode !== "general" && <Badge>{mode.short}</Badge>}
            {project && <Badge tone="spark">{project}</Badge>}
            <span className="text-xs text-ink-400">{timeAgo(c.updated_at)}</span>
          </div>
        </Link>
      )}
      {!editing && (
        <div className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
          <IconBtn label="Rename" onClick={() => setEditing(true)}>
            <Pencil className="size-4" />
          </IconBtn>
          <IconBtn label="Move to project" onClick={onMove}>
            <FolderInput className="size-4" />
          </IconBtn>
          <IconBtn
            label="Delete"
            danger
            onClick={() => {
              if (!window.confirm(`Delete "${c.title}"? This can't be undone.`)) return;
              del.mutate(c.id, {
                onSuccess: () => toast("Chat deleted."),
                onError: (e) => toast(e.message, "error"),
              });
            }}
          >
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      )}
    </li>
  );
}

function IconBtn({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={
        "rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-800 " +
        (danger ? "hover:text-red-500" : "hover:text-ink-50")
      }
    >
      {children}
    </button>
  );
}

function MoveModal({
  conversation,
  onClose,
}: {
  conversation: ConversationSummary;
  onClose: () => void;
}) {
  const { data: projects } = useProjects();
  const move = useMoveConversation();
  const [target, setTarget] = useState(conversation.project_id ?? "");

  return (
    <Modal open onClose={onClose} title="Move chat to a project">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          move.mutate(
            { id: conversation.id, projectId: target || null },
            {
              onSuccess: () => {
                toast(target ? "Chat moved." : "Chat removed from project.", "success");
                onClose();
              },
              onError: (err) => toast(err.message, "error"),
            },
          );
        }}
      >
        <p className="truncate text-sm text-ink-300">{conversation.title}</p>
        <Field label="Project">
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">No project</option>
            {projects?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={move.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
