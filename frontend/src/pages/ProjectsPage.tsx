import { motion } from "motion/react";
import { FolderKanban, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Badge,
  Button,
  CenteredSpinner,
  EmptyBlock,
  ErrorNote,
  Field,
  Input,
  Modal,
  Page,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { STATUSES } from "@/lib/projects";
import { toast } from "@/lib/toast";
import { useCreateProject, useProjects } from "@/services/workspace";
import type { ProjectStatus } from "@/types/workspace";

export function ProjectsPage() {
  const { data: projects, isLoading, error } = useProjects();
  const [open, setOpen] = useState(false);

  return (
    <Page wide>
      <PageHeader
        icon={<FolderKanban className="size-5" />}
        title="Projects"
        description="Keep each project's chats, files, notes and docs together."
        actions={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> New project
          </Button>
        }
      />

      <div className="mt-8">
        {isLoading ? (
          <CenteredSpinner />
        ) : error ? (
          <ErrorNote>Couldn't load projects: {error.message}</ErrorNote>
        ) : projects?.length === 0 ? (
          <EmptyBlock
            icon={<FolderKanban className="size-6" />}
            title="No projects yet"
            text="Create a project to give BuildMate context about what you're building."
            action={
              <Button variant="primary" onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Create a project
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects?.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <Link
                  to={`/projects/${p.id}`}
                  className="flex h-full flex-col rounded-2xl border border-ink-800 bg-ink-900 p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-spark-400/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-ink-50">{p.title}</h2>
                    <Badge tone={p.status === "done" ? "green" : "spark"}>{p.status}</Badge>
                  </div>
                  <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-ink-400">
                    {p.description || "No description yet."}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2 text-xs text-ink-400">
                    <span className="truncate">{p.tech_stack}</span>
                    <span className="shrink-0">Updated {timeAgo(p.updated_at)}</span>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <NewProjectModal open={open} onClose={() => setOpen(false)} />
    </Page>
  );
}

function NewProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateProject();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [techStack, setTechStack] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("idea");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { title, description, tech_stack: techStack, status },
      {
        onSuccess: (p) => {
          toast("Project created.", "success");
          onClose();
          setTitle("");
          setDescription("");
          setTechStack("");
          navigate(`/projects/${p.id}`);
        },
      },
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="New project">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title">
          <Input
            autoFocus
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Smart Attendance System"
          />
        </Field>
        <Field label="Description" hint="optional">
          <Textarea
            rows={3}
            maxLength={10000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What problem does it solve? Who is it for?"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tech stack" hint="optional">
            <Input
              maxLength={500}
              value={techStack}
              onChange={(e) => setTechStack(e.target.value)}
              placeholder="Python, OpenCV, React"
            />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
              {STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {create.error && <ErrorNote>{create.error.message}</ErrorNote>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
