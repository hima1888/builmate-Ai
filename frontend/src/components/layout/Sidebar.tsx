import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  FolderKanban,
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, useMatch, useNavigate } from "react-router-dom";
import { Wordmark } from "@/components/brand/Logo";
import { useAuth } from "@/features/auth/authContext";
import {
  useConversations,
  useDeleteConversation,
  useRenameConversation,
} from "@/features/conversations/api";
import { MODE_BY_ID } from "@/features/modes";
import { cn } from "@/lib/cn";
import { signOut } from "@/lib/supabase";
import { applyTheme, getStoredTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { useMe, useUpdateSettings } from "@/services/workspace";
import type { ConversationSummary } from "@/types/chat";

interface SidebarProps {
  onClose: () => void;
  onNavigate?: () => void;
}

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/roadmaps", label: "Roadmaps", icon: Map },
  { to: "/quizzes", label: "Quizzes", icon: ListChecks },
  { to: "/history", label: "Chat history", icon: History },
];

export function Sidebar({ onClose, onNavigate }: SidebarProps) {
  const navigate = useNavigate();
  const activeId = useMatch("/chat/:conversationId")?.params.conversationId;
  const { data: conversations, isLoading, isError } = useConversations();
  const del = useDeleteConversation();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  // Ctrl/Cmd+K focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? conversations?.filter((c) => c.title.toLowerCase().includes(q)) : conversations;
  }, [conversations, query]);

  const remove = (c: ConversationSummary) => {
    if (!window.confirm(`Delete "${c.title}"? This can't be undone.`)) return;
    del.mutate(c.id, { onError: (e) => toast(`Couldn't delete: ${e.message}`, "error") });
    if (c.id === activeId) navigate("/chat");
  };

  return (
    <aside className="flex h-full w-72 flex-col border-r border-ink-800 bg-ink-900">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <button onClick={() => go("/dashboard")} aria-label="BuildMate AI dashboard">
          <Wordmark />
        </button>
        <button
          onClick={onClose}
          className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
          aria-label="Close sidebar"
          title="Close sidebar (Ctrl+B)"
        >
          <PanelLeftClose className="size-[18px]" />
        </button>
      </div>

      <div className="px-3">
        <button
          onClick={() => go("/chat")}
          className="flex w-full items-center gap-2.5 rounded-xl border border-ink-700 px-3 py-2.5 text-sm font-medium text-ink-100 transition hover:border-spark-400/50 hover:bg-ink-850"
          title="New chat (Ctrl+Shift+O)"
        >
          <SquarePen className="size-4 text-spark-400" />
          New chat
          <kbd className="ml-auto hidden font-sans text-[10px] text-ink-400 lg:block">⌃⇧O</kbd>
        </button>
      </div>

      <nav className="mt-3 space-y-0.5 px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition",
                isActive
                  ? "bg-ink-800 font-medium text-ink-50"
                  : "text-ink-300 hover:bg-ink-850 hover:text-ink-50",
              )
            }
          >
            <item.icon className="size-4 opacity-80" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-4 px-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-400" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) go(`/history?q=${encodeURIComponent(query)}`);
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Search chats  (Ctrl+K)"
            aria-label="Search chats"
            className="w-full rounded-lg border border-ink-800 bg-ink-950/50 py-1.5 pr-7 pl-8 text-[13px] text-ink-100 placeholder:text-ink-400 focus:border-spark-400/50 focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-50"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex-1 overflow-y-auto px-3 pb-4">
        <p className="px-2 pb-2 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">
          {query ? "Matching titles" : "Recent"}
        </p>
        {isLoading && (
          <div className="space-y-2 px-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-7 animate-pulse rounded-md bg-ink-850" />
            ))}
          </div>
        )}
        {isError && <p className="px-2 text-sm text-red-500">Couldn't load your chats.</p>}
        {filtered?.length === 0 && (
          <p className="px-2 text-sm text-ink-400">
            {query ? (
              <>
                No titles match.{" "}
                <button
                  className="text-spark-400 hover:underline"
                  onClick={() => go(`/history?q=${encodeURIComponent(query)}`)}
                >
                  Search messages
                </button>
              </>
            ) : (
              "Your conversations will appear here."
            )}
          </p>
        )}
        <ul className="space-y-0.5">
          <AnimatePresence initial={false}>
            {filtered?.slice(0, 60).map((c) => (
              <ConversationItem
                key={c.id}
                conversation={c}
                active={c.id === activeId}
                onOpen={() => go(`/chat/${c.id}`)}
                onDelete={() => remove(c)}
              />
            ))}
          </AnimatePresence>
        </ul>
      </div>

      <UserMenu onNavigate={go} />
    </aside>
  );
}

function ConversationItem({
  conversation: c,
  active,
  onOpen,
  onDelete,
}: {
  conversation: ConversationSummary;
  active: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(c.title);
  const rename = useRenameConversation();
  const Icon = MODE_BY_ID[c.mode]?.icon ?? MODE_BY_ID.general.icon;

  const save = () => {
    const t = title.trim();
    setRenaming(false);
    if (t && t !== c.title) {
      rename.mutate(
        { id: c.id, title: t },
        { onError: (e) => toast(`Couldn't rename: ${e.message}`, "error") },
      );
    } else setTitle(c.title);
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.18 }}
      className="group relative"
    >
      {renaming ? (
        <div className="flex items-center gap-1 rounded-lg bg-ink-800 px-1.5 py-1">
          <input
            autoFocus
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") {
                setTitle(c.title);
                setRenaming(false);
              }
            }}
            onBlur={save}
            aria-label="Conversation title"
            className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm text-ink-50 focus:outline-none"
          />
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={save}
            className="rounded p-1 text-ink-300 hover:text-ink-50"
            aria-label="Save title"
          >
            <Check className="size-3.5" />
          </button>
        </div>
      ) : (
        <>
          <button
            onClick={onOpen}
            onDoubleClick={() => setRenaming(true)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 pr-16 text-left text-sm transition",
              active ? "bg-ink-800 text-ink-50" : "text-ink-300 hover:bg-ink-850 hover:text-ink-50",
            )}
          >
            <Icon className="size-4 shrink-0 opacity-60" />
            <span className="truncate">{c.title}</span>
          </button>
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
            <button
              onClick={() => {
                setTitle(c.title);
                setRenaming(true);
              }}
              className="rounded-md p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-50"
              aria-label={`Rename ${c.title}`}
              title="Rename"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              onClick={onDelete}
              className="rounded-md p-1.5 text-ink-400 hover:bg-ink-700 hover:text-red-500"
              aria-label={`Delete ${c.title}`}
              title="Delete"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </>
      )}
    </motion.li>
  );
}

function UserMenu({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const { data: me } = useMe();
  const updateSettings = useUpdateSettings();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const name = me?.profile.display_name || user?.email?.split("@")[0] || "Student";
  const isLight = document.documentElement.classList.contains("light");

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggleTheme = () => {
    const next = getStoredTheme() === "light" || isLight ? "dark" : "light";
    applyTheme(next);
    updateSettings.mutate({ theme: next });
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative border-t border-ink-800 p-2">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            className="absolute right-2 bottom-full left-2 mb-1 rounded-xl border border-ink-700 bg-ink-900 p-1 shadow-2xl"
          >
            <MenuItem icon={<User className="size-4" />} onClick={() => onNavigate("/profile")}>
              Profile
            </MenuItem>
            <MenuItem
              icon={<Settings className="size-4" />}
              onClick={() => onNavigate("/settings")}
            >
              Settings
            </MenuItem>
            <MenuItem
              icon={isLight ? <Moon className="size-4" /> : <Sun className="size-4" />}
              onClick={toggleTheme}
            >
              {isLight ? "Dark theme" : "Light theme"}
            </MenuItem>
            <div className="my-1 h-px bg-ink-800" />
            <MenuItem icon={<LogOut className="size-4" />} onClick={() => void signOut()}>
              Sign out
            </MenuItem>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-ink-850"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-spark-400 to-ember-500 text-sm font-semibold text-[#16120c]">
          {name[0]?.toUpperCase() ?? "?"}
        </div>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink-50">{name}</span>
          <span className="block truncate text-xs text-ink-400">{user?.email}</span>
        </span>
        <MoreHorizontal className="size-4 text-ink-400" />
      </button>
    </div>
  );
}

function MenuItem({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-300 transition hover:bg-ink-850 hover:text-ink-50"
    >
      <span className="text-ink-400">{icon}</span>
      {children}
    </button>
  );
}
