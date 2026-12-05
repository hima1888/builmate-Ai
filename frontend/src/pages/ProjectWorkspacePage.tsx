import {
  ArrowLeft,
  BookOpen,
  Check,
  FileText,
  FolderKanban,
  ImageIcon,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageSquare,
  Network,
  Pencil,
  Plus,
  ScrollText,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CenteredSpinner,
  ErrorNote,
  Field,
  Input,
  Modal,
  Page,
  Select,
  Textarea,
} from "@/components/ui";
import { useConversationSearch } from "@/features/conversations/api";
import { MODE_BY_ID } from "@/features/modes";
import { ApiError } from "@/lib/api";
import { formatBytes, timeAgo } from "@/lib/format";
import { toast } from "@/lib/toast";
import {
  uploadFile,
  useDeleteFile,
  useDeleteProject,
  useFiles,
  useProject,
  useUpdateProject,
} from "@/services/workspace";
import type { Mode } from "@/types/chat";
import type { ProjectDetail, ProjectStatus } from "@/types/workspace";
import { STATUSES } from "@/lib/projects";

const ACTIONS: { label: string; mode: Mode; icon: typeof Lightbulb; prompt: string }[] = [
  {
    label: "Refine the idea",
    mode: "ideas",
    icon: Lightbulb,
    prompt: "Review my project idea. Suggest improvements, key features for the MVP and risks.",
  },
  {
    label: "Abstract & objectives",
    mode: "docs",
    icon: ScrollText,
    prompt: "Write the abstract, introduction, problem statement and objectives for my project.",
  },
  {
    label: "Architecture",
    mode: "docs",
    icon: Network,
    prompt:
      "Describe the system architecture for my project with modules, data flow and a Mermaid diagram.",
  },
  {
    label: "Requirements",
    mode: "docs",
    icon: FileText,
    prompt:
      "List the functional, non-functional, hardware and software requirements for my project.",
  },
  {
    label: "README.md",
    mode: "docs",
    icon: FileText,
    prompt: "Generate a complete README.md for my project with setup, usage and structure.",
  },
  {
    label: "Viva questions",
    mode: "exam",
    icon: BookOpen,
    prompt: "Give me the 15 most likely viva questions for my project, with strong answers.",
  },
];

export function ProjectWorkspacePage() {
  const { projectId } = useParams();
  const { data: project, isLoading, error } = useProject(projectId);

  if (error instanceof ApiError && error.status === 404) return <Navigate to="/projects" replace />;
  if (isLoading || !project) {
    return (
      <Page wide>
        {error ? (
          <ErrorNote>Couldn't load the project: {error.message}</ErrorNote>
        ) : (
          <CenteredSpinner />
        )}
      </Page>
    );
  }
  return <Workspace project={project} />;
}

function Workspace({ project }: { project: ProjectDetail }) {
  const navigate = useNavigate();
  const update = useUpdateProject(project.id);
  const del = useDeleteProject();
  const [editing, setEditing] = useState(false);
  const chat = (mode: Mode, prompt = "") =>
    navigate(
      `/chat?mode=${mode}&project=${project.id}${prompt ? `&prompt=${encodeURIComponent(prompt)}` : ""}`,
    );

  return (
    <Page wide>
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-50"
      >
        <ArrowLeft className="size-4" /> All projects
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-ink-800 bg-ink-900 text-spark-400 shadow-soft">
            <FolderKanban className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words text-ink-50">
              {project.title}
            </h1>
            <p className="mt-1 text-sm text-ink-400">
              {project.tech_stack || "No tech stack yet"} · updated {timeAgo(project.updated_at)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Select
            aria-label="Project status"
            value={project.status}
            onChange={(e) =>
              update.mutate(
                { status: e.target.value as ProjectStatus },
                { onError: (err) => toast(err.message, "error") },
              )
            }
            className="w-auto py-2"
          >
            {STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => setEditing(true)}>
            <Pencil className="size-3.5" /> Edit
          </Button>
          <Button
            size="sm"
            variant="danger"
            loading={del.isPending}
            onClick={() => {
              if (
                !window.confirm(`Delete project "${project.title}"? Its chats and files are kept.`)
              )
                return;
              del.mutate(project.id, {
                onSuccess: () => {
                  toast("Project deleted.", "success");
                  navigate("/projects");
                },
                onError: (err) => toast(err.message, "error"),
              });
            }}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </div>
      </div>

      {project.description && (
        <p className="mt-5 max-w-3xl text-[15px] leading-7 whitespace-pre-wrap text-ink-300">
          {project.description}
        </p>
      )}

      <Card className="mt-6 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-ink-50">Ask BuildMate about this project</h2>
          <Button size="sm" variant="primary" onClick={() => chat("general")}>
            <Plus className="size-3.5" /> New project chat
          </Button>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ACTIONS.map((a) => (
            <button
              key={a.label}
              onClick={() => chat(a.mode, a.prompt)}
              className="flex items-center gap-3 rounded-xl border border-ink-800 px-3.5 py-3 text-left text-sm text-ink-300 transition hover:border-spark-400/40 hover:text-ink-50"
            >
              <a.icon className="size-4 shrink-0 text-spark-400" />
              {a.label}
            </button>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ProjectChats projectId={project.id} count={project.conversation_count} />
        <ProjectFiles projectId={project.id} />
      </div>

      <Notes project={project} />

      <EditProjectModal project={project} open={editing} onClose={() => setEditing(false)} />
    </Page>
  );
}

function ProjectChats({ projectId, count }: { projectId: string; count: number }) {
  const { data, isLoading } = useConversationSearch("", projectId);
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-ink-50">
        <MessageSquare className="size-4 text-spark-400" /> Chats
        <Badge>{count}</Badge>
      </h2>
      {isLoading ? (
        <CenteredSpinner />
      ) : data?.length ? (
        <ul className="mt-3 divide-y divide-ink-800">
          {data.map((c) => {
            const Icon = MODE_BY_ID[c.mode]?.icon ?? MessageSquare;
            return (
              <li key={c.id}>
                <Link
                  to={`/chat/${c.id}`}
                  className="flex items-center gap-3 rounded-lg px-1 py-2.5 transition hover:bg-ink-850"
                >
                  <Icon className="size-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-100">{c.title}</span>
                  <span className="shrink-0 text-xs text-ink-400">{timeAgo(c.updated_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-400">
          No chats yet. Use a quick action above to start one.
        </p>
      )}
    </Card>
  );
}

function ProjectFiles({ projectId }: { projectId: string }) {
  const { data: files, isLoading } = useFiles(projectId);
  const del = useDeleteFile();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);

  const onPick = async (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) {
      setUploading((n) => n + 1);
      try {
        const up = await uploadFile(f, projectId);
        toast(
          up.warning ? `${up.filename}: ${up.warning}` : `${up.filename} uploaded.`,
          up.warning ? "info" : "success",
        );
      } catch (err) {
        toast(`${f.name}: ${err instanceof Error ? err.message : "upload failed"}`, "error");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold text-ink-50">
          <FileText className="size-4 text-spark-400" /> Files
          <Badge>{files?.length ?? 0}</Badge>
        </h2>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.docx,.txt,.md,.csv,.py,.java,.c,.cpp,.js,.ts,.html,.css,.sql,.png,.jpg,.jpeg,.webp,.gif"
          onChange={(e) => {
            void onPick(e.target.files);
            e.target.value = "";
          }}
        />
        <Button size="sm" onClick={() => input.current?.click()} loading={uploading > 0}>
          <Upload className="size-3.5" /> Upload
        </Button>
      </div>
      {isLoading ? (
        <CenteredSpinner />
      ) : files?.length ? (
        <ul className="mt-3 divide-y divide-ink-800">
          {files.map((f) => (
            <li key={f.id} className="group flex items-center gap-3 py-2.5">
              {f.kind === "image" ? (
                <ImageIcon className="size-4 shrink-0 text-sky-500" />
              ) : (
                <FileText className="size-4 shrink-0 text-spark-400" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink-100">{f.filename}</span>
                <span className="text-xs text-ink-400">
                  {formatBytes(f.size_bytes)}
                  {f.page_count ? ` · ${f.page_count} pages` : ""}
                  {f.kind === "document" && !f.has_text ? " · no readable text" : ""}
                </span>
              </span>
              {f.kind === "document" && f.has_text && (
                <Link
                  to={`/quizzes?file=${f.id}`}
                  className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-50"
                  title="Make a quiz from this file"
                  aria-label={`Make a quiz from ${f.filename}`}
                >
                  <ListChecks className="size-4" />
                </Link>
              )}
              <button
                onClick={() => {
                  if (!window.confirm(`Delete ${f.filename}?`)) return;
                  del.mutate(f.id, { onError: (err) => toast(err.message, "error") });
                }}
                className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 hover:text-red-500"
                aria-label={`Delete ${f.filename}`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-400">
          Upload reports, papers or code. Attach them in chats to ask questions about them.
        </p>
      )}
    </Card>
  );
}

function Notes({ project }: { project: ProjectDetail }) {
  const update = useUpdateProject(project.id);
  const [notes, setNotes] = useState(project.notes);
  const [saved, setSaved] = useState(true);
  const mutate = update.mutate;

  // Autosave a second after typing stops.
  useEffect(() => {
    if (notes === project.notes) return;
    const t = setTimeout(() => {
      mutate(
        { notes },
        {
          onSuccess: () => setSaved(true),
          onError: (err) => toast(`Notes not saved: ${err.message}`, "error"),
        },
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [notes, project.notes, mutate]);

  return (
    <Card className="mt-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-ink-50">Notes</h2>
        <span className="flex items-center gap-1.5 text-xs text-ink-400">
          {update.isPending ? (
            <>
              <Loader2 className="size-3 animate-spin" /> Saving…
            </>
          ) : saved ? (
            <>
              <Check className="size-3" /> Saved
            </>
          ) : (
            "Unsaved"
          )}
        </span>
      </div>
      <Textarea
        rows={8}
        maxLength={50000}
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value);
          setSaved(false);
        }}
        placeholder="Meeting notes, decisions, to-dos… BuildMate reads these in project chats."
        className="mt-3 font-mono text-[13px]"
      />
    </Card>
  );
}

function EditProjectModal({
  project,
  open,
  onClose,
}: {
  project: ProjectDetail;
  open: boolean;
  onClose: () => void;
}) {
  const update = useUpdateProject(project.id);
  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(project.description);
  const [techStack, setTechStack] = useState(project.tech_stack);

  return (
    <Modal open={open} onClose={onClose} title="Edit project">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate(
            { title, description, tech_stack: techStack },
            {
              onSuccess: () => {
                toast("Project updated.", "success");
                onClose();
              },
            },
          );
        }}
        className="space-y-4"
      >
        <Field label="Title">
          <Input
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label="Description">
          <Textarea
            rows={4}
            maxLength={10000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="Tech stack">
          <Input maxLength={500} value={techStack} onChange={(e) => setTechStack(e.target.value)} />
        </Field>
        {update.error && <ErrorNote>{update.error.message}</ErrorNote>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
