import { create } from "zustand";
import { conversationKeys, fetchConversation } from "@/features/conversations/api";
import { streamChat, type ChatBody } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { Attachment, ConversationDetail, Message, Mode } from "@/types/chat";

/**
 * The turn currently being sent. Saved messages come from the API (react-query);
 * this only holds what isn't in the database view yet.
 */
export interface PendingTurn {
  /** conversation id, or "new" until the server has created the conversation */
  key: string;
  /** shown until the server's copy of the conversation is loaded ("" for regenerate) */
  userText: string;
  attachments: Attachment[];
  reply: string;
  status: "streaming" | "error";
  error?: string;
}

export interface SendOptions {
  text: string;
  mode: Mode;
  conversationId?: string;
  projectId?: string;
  attachments?: Attachment[];
  /** Replace this saved user message (and everything after it). */
  editMessageId?: string;
  /** Drop the last reply and generate it again. */
  regenerate?: boolean;
  onCreated?: (id: string) => void;
}

interface ChatState {
  pending: PendingTurn | null;
  abort: AbortController | null;
  send: (opts: SendOptions) => Promise<void>;
  stop: () => void;
  dismissError: () => void;
  reset: () => void;
}

/** Hide messages the server is about to replace, so the page doesn't flash old content. */
function truncateCached(id: string, keep: (messages: Message[]) => Message[]) {
  queryClient.setQueryData<ConversationDetail>(conversationKeys.detail(id), (old) =>
    old ? { ...old, messages: keep(old.messages) } : old,
  );
}

export const useChatStore = create<ChatState>()((set, get) => {
  const patch = (fn: (p: PendingTurn) => Partial<PendingTurn>) =>
    set((s) => (s.pending ? { pending: { ...s.pending, ...fn(s.pending) } } : s));

  /** Load the saved conversation, then swap it in and clear the pending turn in one render. */
  const settle = async (id: string, after: PendingTurn | null) => {
    let fresh: ConversationDetail | undefined;
    try {
      fresh = await fetchConversation(id);
    } catch {
      /* fall back to a normal refetch below */
    }
    if (fresh) queryClient.setQueryData(conversationKeys.detail(id), fresh);
    else void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(id) });
    set({ pending: after });
    void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["usage"] });
  };

  return {
    pending: null,
    abort: null,

    send: async (opts) => {
      const message = opts.text.trim();
      const attachments = opts.attachments ?? [];
      if (get().pending?.status === "streaming") return;
      if (!opts.regenerate && !message && attachments.length === 0) return;

      let id = opts.conversationId;
      if (id && opts.editMessageId) {
        const editId = opts.editMessageId;
        truncateCached(id, (msgs) => {
          const i = msgs.findIndex((m) => m.id === editId);
          return i < 0 ? msgs : msgs.slice(0, i);
        });
      } else if (id && opts.regenerate) {
        truncateCached(id, (msgs) => {
          let last = msgs.length - 1;
          while (last >= 0 && msgs[last].role !== "user") last--;
          return msgs.slice(0, last + 1);
        });
      }

      const abort = new AbortController();
      set({
        abort,
        pending: {
          key: id ?? "new",
          userText: opts.regenerate ? "" : message,
          attachments: opts.regenerate ? [] : attachments,
          reply: "",
          status: "streaming",
        },
      });

      const body: ChatBody = {
        message,
        mode: opts.mode,
        conversation_id: id,
        project_id: id ? undefined : opts.projectId,
        attachment_ids: attachments.map((a) => a.id),
        regenerate: opts.regenerate || undefined,
        edit_message_id: opts.editMessageId,
      };

      let gotMeta = false;
      try {
        await streamChat(body, {
          signal: abort.signal,
          onMeta: (meta) => {
            gotMeta = true;
            id = meta.conversation_id;
            if (meta.is_new) {
              const now = new Date().toISOString();
              // Seed an empty conversation so the page doesn't fetch mid-stream.
              queryClient.setQueryData<ConversationDetail>(conversationKeys.detail(id), {
                id,
                title: meta.title,
                mode: meta.mode,
                project_id: opts.projectId ?? null,
                created_at: now,
                updated_at: now,
                messages: [],
              });
              patch(() => ({ key: id! }));
              void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
              opts.onCreated?.(id);
            } else {
              const removed = new Set(meta.removed_message_ids);
              truncateCached(id, (msgs) => msgs.filter((m) => !removed.has(m.id)));
              queryClient.setQueryData<ConversationDetail>(conversationKeys.detail(id), (old) =>
                old ? { ...old, mode: meta.mode } : old,
              );
            }
          },
          onDelta: (t) => patch((p) => ({ reply: p.reply + t })),
        });
        if (id) await settle(id, null);
        else set({ pending: null });
      } catch (err) {
        const aborted = err instanceof DOMException && err.name === "AbortError";
        const msg = err instanceof Error ? err.message : "Something went wrong. Please try again.";
        if (gotMeta && id) {
          // The server saved the user's message (and any partial reply): reload from it.
          await settle(
            id,
            aborted
              ? null
              : { key: id, userText: "", attachments: [], reply: "", status: "error", error: msg },
          );
        } else if (!aborted) {
          // Rejected before anything was saved: keep the user's text visible with the error.
          patch(() => ({ status: "error", error: msg }));
          if (id) void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(id) });
        } else {
          set({ pending: null });
          void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
        }
      } finally {
        if (get().abort === abort) set({ abort: null });
      }
    },

    stop: () => get().abort?.abort(),

    dismissError: () => {
      if (get().pending?.status === "error") set({ pending: null });
    },

    reset: () => {
      get().abort?.abort();
      set({ pending: null, abort: null });
    },
  };
});
