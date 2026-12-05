import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  BookMarked,
  Check,
  Clock,
  Flag,
  Map,
  MessageSquare,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CenteredSpinner,
  ErrorNote,
  Field,
  Input,
  Page,
  PageHeader,
  ProgressBar,
  Select,
  Textarea,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { toast } from "@/lib/toast";
import {
  useCreateRoadmap,
  useDeleteRoadmap,
  useMe,
  useRoadmap,
  useRoadmaps,
  useToggleWeek,
  type RoadmapRequest,
} from "@/services/workspace";
import type { Roadmap, RoadmapWeek } from "@/types/workspace";

const progress = (weeks: RoadmapWeek[]) =>
  weeks.length ? Math.round((weeks.filter((w) => w.done).length / weeks.length) * 100) : 0;

export function RoadmapsPage() {
  const { data: roadmaps, isLoading } = useRoadmaps();

  return (
    <Page wide>
      <PageHeader
        icon={<Map className="size-5" />}
        title="Learning roadmaps"
        description="A personalised week-by-week plan for your goal, level and study time."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <RoadmapForm />
        </div>
        <div className="lg:col-span-3">
          <h2 className="text-sm font-semibold tracking-wide text-ink-400 uppercase">
            Your roadmaps
          </h2>
          {isLoading ? (
            <CenteredSpinner />
          ) : roadmaps?.length ? (
            <div className="mt-3 space-y-3">
              {roadmaps.map((r) => (
                <Link
                  key={r.id}
                  to={`/roadmaps/${r.id}`}
                  className="block rounded-2xl border border-ink-800 bg-ink-900 p-4 shadow-soft transition hover:border-spark-400/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-50">{r.title}</p>
                      <p className="mt-0.5 truncate text-sm text-ink-400">{r.goal}</p>
                    </div>
                    <Badge tone="spark">{r.duration_weeks} weeks</Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={progress(r.weeks)} className="flex-1" />
                    <span className="text-xs text-ink-400">{progress(r.weeks)}%</span>
                  </div>
                  <p className="mt-2 text-xs text-ink-400">Created {timeAgo(r.created_at)}</p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl border border-dashed border-ink-700 p-8 text-center text-sm text-ink-400">
              Your generated roadmaps will appear here.
            </p>
          )}
        </div>
      </div>
    </Page>
  );
}

function RoadmapForm() {
  const navigate = useNavigate();
  const create = useCreateRoadmap();
  const { data: me } = useMe();
  const [form, setForm] = useState<RoadmapRequest>({
    goal: "",
    skill_level: "beginner",
    hours_per_week: 6,
    duration_weeks: 8,
    focus: "",
  });
  const level = form.skill_level;
  const set = <K extends keyof RoadmapRequest>(k: K, v: RoadmapRequest[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { ...form, skill_level: level ?? me?.profile.skill_level ?? "beginner" },
      {
        onSuccess: (r) => {
          toast("Roadmap ready!", "success");
          navigate(`/roadmaps/${r.id}`);
        },
      },
    );
  };

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-ink-50">
        <Sparkles className="size-4 text-spark-400" /> Create a roadmap
      </h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label="Your goal">
          <Textarea
            required
            minLength={3}
            maxLength={500}
            rows={3}
            value={form.goal}
            onChange={(e) => set("goal", e.target.value)}
            placeholder="e.g. Become a junior full-stack web developer"
          />
        </Field>
        <Field label="Current level">
          <Select
            value={form.skill_level}
            onChange={(e) => set("skill_level", e.target.value as RoadmapRequest["skill_level"])}
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hours / week">
            <Input
              type="number"
              min={1}
              max={60}
              required
              value={form.hours_per_week}
              onChange={(e) => set("hours_per_week", Number(e.target.value))}
            />
          </Field>
          <Field label="Weeks">
            <Input
              type="number"
              min={1}
              max={26}
              required
              value={form.duration_weeks}
              onChange={(e) => set("duration_weeks", Number(e.target.value))}
            />
          </Field>
        </div>
        <Field label="Preferences" hint="optional">
          <Input
            maxLength={500}
            value={form.focus}
            onChange={(e) => set("focus", e.target.value)}
            placeholder="e.g. focus on Python, include projects"
          />
        </Field>
        {create.error && <ErrorNote>{create.error.message}</ErrorNote>}
        <Button type="submit" variant="primary" className="w-full" loading={create.isPending}>
          {create.isPending ? "Planning your weeks…" : "Generate roadmap"}
        </Button>
        {create.isPending && (
          <p className="text-center text-xs text-ink-400">This usually takes 20–60 seconds.</p>
        )}
      </form>
    </Card>
  );
}

export function RoadmapDetailPage() {
  const { roadmapId } = useParams();
  const { data, isLoading, error } = useRoadmap(roadmapId);
  if (error instanceof ApiError && error.status === 404) return <Navigate to="/roadmaps" replace />;
  return (
    <Page>
      <Link
        to="/roadmaps"
        className="inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-50"
      >
        <ArrowLeft className="size-4" /> All roadmaps
      </Link>
      {isLoading || !data ? (
        error ? (
          <ErrorNote>{error.message}</ErrorNote>
        ) : (
          <CenteredSpinner />
        )
      ) : (
        <RoadmapView roadmap={data} />
      )}
    </Page>
  );
}

function RoadmapView({ roadmap }: { roadmap: Roadmap }) {
  const toggle = useToggleWeek(roadmap.id);
  const del = useDeleteRoadmap();
  const navigate = useNavigate();
  const pct = progress(roadmap.weeks);
  const [openWeek, setOpenWeek] = useState<number | null>(
    roadmap.weeks.find((w) => !w.done)?.week ?? null,
  );

  return (
    <>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-50">{roadmap.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge>
              <Target className="size-3" /> {roadmap.skill_level}
            </Badge>
            <Badge>
              <Clock className="size-3" /> {roadmap.hours_per_week} h/week
            </Badge>
            <Badge>{roadmap.duration_weeks} weeks</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() =>
              navigate(
                `/chat?mode=roadmap&prompt=${encodeURIComponent(
                  `I'm following my roadmap "${roadmap.title}" (goal: ${roadmap.goal}). `,
                )}`,
              )
            }
          >
            <MessageSquare className="size-3.5" /> Ask about it
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (!window.confirm("Delete this roadmap?")) return;
              del.mutate(roadmap.id, {
                onSuccess: () => navigate("/roadmaps"),
                onError: (e) => toast(e.message, "error"),
              });
            }}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
      <p className="mt-4 text-[15px] leading-7 text-ink-300">{roadmap.summary}</p>

      <Card className="mt-5 flex items-center gap-4 p-4">
        <ProgressBar value={pct} className="flex-1" />
        <span className="text-sm font-medium text-ink-50">{pct}% complete</span>
      </Card>

      <ol className="relative mt-6 space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[19px] before:w-px before:bg-ink-800">
        {roadmap.weeks.map((w) => {
          const open = openWeek === w.week;
          return (
            <li key={w.week} className="relative pl-12">
              <button
                onClick={() => toggle.mutate({ week: w.week, done: !w.done })}
                className={cn(
                  "absolute top-3 left-2 grid size-[22px] place-items-center rounded-full border-2 transition",
                  w.done
                    ? "border-transparent bg-gradient-to-br from-spark-400 to-ember-500 text-[#16120c]"
                    : "border-ink-600 bg-ink-950 hover:border-spark-400",
                )}
                aria-label={w.done ? `Mark week ${w.week} not done` : `Mark week ${w.week} done`}
              >
                {w.done && <Check className="size-3" strokeWidth={3} />}
              </button>
              <div
                className={cn(
                  "rounded-2xl border bg-ink-900 shadow-soft transition",
                  w.done ? "border-ink-800 opacity-75" : "border-ink-800",
                )}
              >
                <button
                  onClick={() => setOpenWeek(open ? null : w.week)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  aria-expanded={open}
                >
                  <span className="text-xs font-semibold text-spark-400">WEEK {w.week}</span>
                  <span className={cn("flex-1 font-medium text-ink-50", w.done && "line-through")}>
                    {w.focus}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="grid gap-4 border-t border-ink-800 px-4 py-4 sm:grid-cols-2">
                        <List title="Topics" items={w.topics} />
                        <List title="Practice tasks" items={w.tasks} />
                        <List
                          title="Resources"
                          items={w.resources}
                          icon={<BookMarked className="size-3.5" />}
                        />
                        <div>
                          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                            <Flag className="size-3.5" /> Milestone
                          </p>
                          <p className="mt-1.5 text-sm leading-6 text-ink-300">{w.milestone}</p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function List({ title, items, icon }: { title: string; items: string[]; icon?: React.ReactNode }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-400 uppercase">
        {icon}
        {title}
      </p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-6 text-ink-300">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}
