export type Role = "user" | "assistant";

export type Mode =
  | "general"
  | "ideas"
  | "learn"
  | "code"
  | "debug"
  | "docs"
  | "exam"
  | "documents"
  | "quiz"
  | "roadmap";

export interface Attachment {
  id: string;
  filename: string;
  kind: "document" | "image";
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  attachments: Attachment[];
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: Mode;
  project_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: Message[];
}

/** A message as shown in the chat: saved, or still being sent/streamed. */
export interface DisplayMessage {
  id: string;
  role: Role;
  content: string;
  attachments?: Attachment[];
  pending?: boolean;
  error?: boolean;
  /** true for a message saved in the database (so it can be edited / regenerated) */
  saved?: boolean;
}
