import { FolderKanban, Loader2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Composer, type ComposerHandle } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { useShell } from "@/components/layout/shellContext";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useChatStore } from "@/features/chat/chatStore";
import { useConversation } from "@/features/conversations/api";
import { MODE_BY_ID, isMode } from "@/features/modes";
import { useAutoScroll } from "@/hooks/useAutoScroll";
import { ApiError } from "@/lib/api";
import { useMe, useProject } from "@/services/workspace";
import type { Attachment, DisplayMessage, Mode } from "@/types/chat";

export function ChatPage() {
  const { conversationId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const pending = useChatStore((s) => s.pending);
  const { send, stop } = useChatStore.getState();
  const { data, isLoading, error } = useConversation(conversationId);
  const { data: me } = useMe();
  const { sidebarOpen } = useShell();

  // New chats can be opened as /chat?mode=debug&project=<id>&prompt=...
  const paramMode = params.get("mode");
  const projectParam = conversationId ? undefined : (params.get("project") ?? undefined);
  const [modeOverride, setModeOverride] = useState<{ key: string; mode: Mode }>();
  const key = conversationId ?? `new:${paramMode ?? ""}:${projectParam ?? ""}`;
  const mode: Mode =
    modeOverride?.key === key
      ? modeOverride.mode
      : (data?.mode ?? (isMode(paramMode) ? paramMode : "general"));
  const setMode = (m: Mode) => setModeOverride({ key, mode: m });

  const projectId = data?.project_id ?? projectParam;
  const { data: project } = useProject(projectId);

  // ?prompt= from a project quick action or a quiz/roadmap page pre-fills the box.
  const [prefill] = useState(() => params.get("prompt") ?? undefined);
  const composer = useRef<ComposerHandle>(null);

  const isStreaming = pending?.status === "streaming";
  const here = pending && pending.key === (conversationId ?? "new") ? pending : null;

  const messages = useMemo<DisplayMessage[]>(() => {
    const list: DisplayMessage[] = (data?.messages ?? []).map((m) => ({ ...m, saved: true }));
    if (here?.userText || here?.attachments.length) {
      list.push({
        id: "pending-user",
        role: "user",
        content: here.userText,
        attachments: here.attachments,
      });
    }
    if (here?.status === "streaming") {
      list.push({ id: "pending-reply", role: "assistant", content: here.reply, pending: true });
    } else if (here?.status === "error") {
      list.push({
        id: "pending-error",
        role: "assistant",
        content: here.error ?? "Something went wrong.",
        error: true,
      });
    }
    return list;
  }, [data, here]);

  const last = messages[messages.length - 1];
  const scrollRef = useAutoScroll<HTMLDivElement>(`${messages.length}:${last?.content.length}`);

  if (error instanceof ApiError && error.status === 404) return <Navigate to="/chat" replace />;

  const onCreated = (id: string) => navigate(`/chat/${id}`, { replace: true });

  const submit = (text: string, attachments: Attachment[] = []) => {
    useChatStore.getState().dismissError();
    void send({ text, mode, conversationId, projectId, attachments, onCreated });
  };

  const regenerate = () => {
    if (!conversationId) return;
    useChatStore.getState().dismissError();
    void send({ text: "", mode, conversationId, regenerate: true });
  };

  const edit = (message: DisplayMessage, text: string) => {
    if (!conversationId) return;
    void send({
      text,
      mode,
      conversationId,
      editMessageId: message.id,
      attachments: message.attachments,
    });
  };

  // Starters go through the composer so files already attached there are sent with them.
  const pickStarter = (prompt: string) => composer.current?.applyStarter(prompt);

  // Regenerate is offered on the last reply (or the error that replaced it).
  const lastAssistantIdx = messages.findLastIndex((m) => m.role === "assistant");
  const hasSavedUser = messages.some((m) => m.role === "user" && m.saved);
  const modeInfo = MODE_BY_ID[mode];

  return (
    <div className="flex h-full flex-col">
      {conversationId && data && (
        <header
          className={cn(
            "flex h-14 shrink-0 items-center gap-2 border-b border-ink-800/70 px-4",
            !sidebarOpen && "pl-36",
          )}
        >
          <h1 className="min-w-0 truncate text-sm font-medium text-ink-50">{data.title}</h1>
          <Badge tone="spark" className="shrink-0">
            <modeInfo.icon className="size-3" />
            {modeInfo.short}
          </Badge>
          {project && (
            <Link to={`/projects/${project.id}`} className="shrink-0">
              <Badge className="hover:border-ink-600">
                <FolderKanban className="size-3" />
                <span className="max-w-[140px] truncate">{project.title}</span>
              </Badge>
            </Link>
          )}
        </header>
      )}

      {conversationId && isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-ink-400" />
        </div>
      ) : error && !(error instanceof ApiError && error.status === 404) ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-red-500">
          Couldn't load this conversation. {error.message}
        </div>
      ) : messages.length === 0 ? (
        <EmptyState
          mode={mode}
          onModeChange={setMode}
          onPick={pickStarter}
          name={me?.profile.display_name?.split(" ")[0]}
          projectTitle={project?.title}
        />
      ) : (
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-4 pt-8 pb-8">
            {messages.map((m, i) => (
              <MessageBubble
                key={m.id}
                message={m}
                busy={isStreaming}
                canRegenerate={
                  !!conversationId && hasSavedUser && i === lastAssistantIdx && !m.pending
                }
                onRegenerate={regenerate}
                onEdit={conversationId ? edit : undefined}
              />
            ))}
          </div>
        </div>
      )}
      <Composer
        key={key}
        handleRef={composer}
        onSend={submit}
        onStop={stop}
        isStreaming={isStreaming}
        mode={mode}
        onModeChange={setMode}
        projectId={projectId}
        autoFocusKey={key}
        initialValue={prefill}
        sendOnEnter={me?.settings.send_on_enter ?? true}
      />
    </div>
  );
}
