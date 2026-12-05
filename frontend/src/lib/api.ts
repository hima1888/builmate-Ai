import type { Mode } from "@/types/chat";
import { supabase } from "./supabase";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  // getSession() refreshes the access token first if it has expired.
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function detailMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  // FastAPI validation errors: [{loc, msg}, ...]
  if (Array.isArray(detail) && detail[0]?.msg) {
    return String(detail[0].msg).replace(/^Value error, /, "");
  }
  if (status === 429) return "Too many requests. Please wait a moment.";
  if (status >= 500) return "The server had a problem. Please try again.";
  return `Request failed (${status})`;
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  // The session is no longer valid: clear it here so the user is sent to sign in again.
  if (res.status === 401) void supabase?.auth.signOut({ scope: "local" });
  return new ApiError(res.status, detailMessage(body, res.status));
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const isForm = init.body instanceof FormData;
  try {
    return await fetch(`${API_BASE}/api/v1${path}`, {
      ...init,
      headers: {
        ...(init.body && !isForm ? { "Content-Type": "application/json" } : {}),
        ...(await authHeaders()),
        ...init.headers,
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the BuildMate server. Is the backend running?");
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init);
  if (!res.ok) throw await toApiError(res);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const apiJson = <T>(path: string, method: string, body?: unknown) =>
  apiFetch<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Fetch a protected file and return an object URL (revoke it when done). */
export async function fetchBlobUrl(path: string): Promise<string> {
  const res = await request(path);
  if (!res.ok) throw await toApiError(res);
  return URL.createObjectURL(await res.blob());
}

export interface ChatMeta {
  conversation_id: string;
  title: string;
  is_new: boolean;
  mode: Mode;
  user_message_id: string | null;
  removed_message_ids: string[];
}

export interface ChatBody {
  message: string;
  conversation_id?: string;
  mode: Mode;
  project_id?: string;
  attachment_ids?: string[];
  regenerate?: boolean;
  edit_message_id?: string;
}

export interface StreamHandlers {
  onMeta: (meta: ChatMeta) => void;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}

/**
 * Send one message and read the Server-Sent Events reply.
 * (EventSource only supports GET, so the SSE stream is parsed by hand.)
 */
export async function streamChat(body: ChatBody, { onMeta, onDelta, signal }: StreamHandlers) {
  const res = await request("/chat/stream", {
    method: "POST",
    headers: { Accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw await toApiError(res);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value.replace(/\r\n/g, "\n");

    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);

      let event = "message";
      const dataLines: string[] = [];
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      }
      if (dataLines.length === 0) continue;
      const data = JSON.parse(dataLines.join("\n"));

      if (event === "meta") onMeta(data as ChatMeta);
      else if (event === "delta") onDelta(data.text as string);
      else if (event === "error") throw new ApiError(502, data.message as string);
      else if (event === "done") return;
    }
  }
}
