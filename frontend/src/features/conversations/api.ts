import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch, apiJson } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { ConversationDetail, ConversationSummary } from "@/types/chat";

export const conversationKeys = {
  list: ["conversations"] as const,
  search: (q: string, projectId?: string) =>
    ["conversations", "search", q, projectId ?? ""] as const,
  detail: (id: string) => ["conversation", id] as const,
};

export const fetchConversation = (id: string) =>
  apiFetch<ConversationDetail>(`/conversations/${id}`);

export function useConversations() {
  return useQuery({
    queryKey: conversationKeys.list,
    queryFn: () => apiFetch<ConversationSummary[]>("/conversations"),
  });
}

/** Server-side search over titles and message text (and/or a project's chats). */
export function useConversationSearch(q: string, projectId?: string) {
  const params = new URLSearchParams({ limit: "200" });
  if (q) params.set("q", q);
  if (projectId) params.set("project_id", projectId);
  return useQuery({
    queryKey: conversationKeys.search(q, projectId),
    queryFn: () => apiFetch<ConversationSummary[]>(`/conversations?${params}`),
    placeholderData: (prev) => prev,
  });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: conversationKeys.detail(id ?? ""),
    queryFn: () => fetchConversation(id!),
    enabled: !!id,
  });
}

const patchSummaries = (fn: (list: ConversationSummary[]) => ConversationSummary[]) => {
  queryClient.setQueriesData<ConversationSummary[]>({ queryKey: conversationKeys.list }, (old) =>
    old ? fn(old) : old,
  );
};

export function useRenameConversation() {
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiJson<void>(`/conversations/${id}`, "PATCH", { title }),
    onMutate: ({ id, title }) => {
      patchSummaries((list) => list.map((c) => (c.id === id ? { ...c, title } : c)));
      queryClient.setQueryData<ConversationDetail>(conversationKeys.detail(id), (old) =>
        old ? { ...old, title } : old,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: conversationKeys.list }),
  });
}

export function useMoveConversation() {
  return useMutation({
    mutationFn: ({ id, projectId }: { id: string; projectId: string | null }) =>
      apiJson<void>(
        `/conversations/${id}`,
        "PATCH",
        projectId ? { project_id: projectId } : { clear_project: true },
      ),
    onSettled: (_d, _e, { id }) => {
      void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
      void queryClient.invalidateQueries({ queryKey: conversationKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: ["project"] });
    },
  });
}

export function useDeleteConversation() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/conversations/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      // Remove from lists straight away; restore if the request fails.
      await queryClient.cancelQueries({ queryKey: conversationKeys.list });
      const previous = queryClient.getQueriesData<ConversationSummary[]>({
        queryKey: conversationKeys.list,
      });
      patchSummaries((list) => list.filter((c) => c.id !== id));
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      ctx?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSuccess: (_data, id) => queryClient.removeQueries({ queryKey: conversationKeys.detail(id) }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: conversationKeys.list });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["project"] });
    },
  });
}
