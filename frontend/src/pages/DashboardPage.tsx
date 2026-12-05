import { motion } from "motion/react";
import {
  ArrowRight,
  FileText,
  FolderKanban,
  ListChecks,
  Map,
  MessageSquare,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Card, Page } from "@/components/ui";
import { useConversations } from "@/features/conversations/api";
import { FEATURES, MODE_BY_ID } from "@/features/modes";
import { timeAgo } from "@/lib/format";
import { useDashboard, useMe, useProjects, useUsage } from "@/services/workspace";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function DashboardPage() {
  const { data: me } = useMe();
  const { data: stats } = useDashboard();
  const { data: conversations } = useConversations();
  const { data: projects } = useProjects();
  const { data: usage } = useUsage(14);
  const name = me?.profile.display_name?.split(" ")[0];

  return (
    <Page wide>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-ink-400">{greeting()}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink-50">
          {name ? `Welcome back, ${name}` : "Welcome to BuildMate"}
        </h1>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          icon={MessageSquare}
          label="Conversations"
          value={stats?.conversations}
          to="/history"
        />
        <Stat icon={FolderKanban} label="Projects" value={stats?.projects} to="/projects" />
        <Stat
          icon={ListChecks}
          label="Avg quiz score"
          value={stats?.average_quiz_score != null ? `${stats.average_quiz_score}%` : "—"}
          sub={stats ? `${stats.quizzes_taken} taken` : undefined}
          to="/quizzes"
        />
        <Stat
          icon={Map}
          label="Roadmap progress"
          value={stats?.roadmap_progress != null ? `${stats.roadmap_progress}%` : "—"}
          sub={stats ? `${stats.roadmaps} roadmap${stats.roadmaps === 1 ? "" : "s"}` : undefined}
          to="/roadmaps"
        />
      </div>

      <h2 className="mt-10 text-sm font-semibold tracking-wide text-ink-400 uppercase">
        Student tools
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
          >
            <Link
              to={f.page ?? `/chat?mode=${f.id}`}
              className="group flex h-full items-start gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-spark-400/40"
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-spark-400/10 text-spark-400 transition group-hover:bg-spark-400/15">
                <f.icon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-ink-50">{f.label}</p>
                <p className="mt-0.5 text-sm leading-5 text-ink-400">{f.description}</p>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-10 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Recent chats" to="/history" />
          <ul className="mt-3 divide-y divide-ink-800">
            {conversations?.slice(0, 6).map((c) => {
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
            {conversations?.length === 0 && (
              <li className="py-6 text-center text-sm text-ink-400">
                No chats yet.{" "}
                <Link to="/chat" className="text-spark-400 hover:underline">
                  Start one
                </Link>
              </li>
            )}
          </ul>
        </Card>

        <Card className="p-5">
          <SectionTitle title="Activity · 14 days" />
          <UsageBars daily={usage?.daily ?? []} />
          <div className="mt-4 flex items-center gap-2 text-sm text-ink-300">
            <Zap className="size-4 text-spark-400" />
            {stats?.requests_this_week ?? 0} AI requests this week
          </div>
          <div className="mt-2 flex items-center gap-2 text-sm text-ink-300">
            <FileText className="size-4 text-spark-400" />
            {stats?.files ?? 0} files uploaded
          </div>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <SectionTitle title="Your projects" to="/projects" />
        {projects?.length ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.slice(0, 6).map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="rounded-xl border border-ink-800 p-3.5 transition hover:border-ink-600 hover:bg-ink-850"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-medium text-ink-50">{p.title}</p>
                  <Badge tone="spark">{p.status}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-ink-400">
                  {p.description || p.tech_stack || "No description yet."}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-400">
            Organise chats, files and notes by project.{" "}
            <Link to="/projects" className="text-spark-400 hover:underline">
              Create your first project
            </Link>
          </p>
        )}
      </Card>
    </Page>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  to,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string | undefined;
  sub?: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-ink-800 bg-ink-900 p-4 shadow-soft transition hover:border-ink-600"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-ink-400">
        <Icon className="size-4 text-spark-400" />
        {label}
      </div>
      <p className="mt-2 text-2xl font-semibold text-ink-50">{value ?? "—"}</p>
      {sub && <p className="text-xs text-ink-400">{sub}</p>}
    </Link>
  );
}

function SectionTitle({ title, to }: { title: string; to?: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-semibold text-ink-50">{title}</h2>
      {to && (
        <Link to={to} className="flex items-center gap-1 text-xs text-spark-400 hover:underline">
          View all <ArrowRight className="size-3" />
        </Link>
      )}
    </div>
  );
}

function UsageBars({ daily }: { daily: { date: string; requests: number }[] }) {
  const max = Math.max(1, ...daily.map((d) => d.requests));
  return (
    <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label="Requests per day">
      {daily.map((d, i) => (
        <div key={d.date} className="group relative flex h-full flex-1 items-end">
          <motion.div
            className="w-full rounded-t bg-gradient-to-t from-spark-500/70 to-spark-400"
            initial={{ height: 0 }}
            animate={{ height: `${Math.max(d.requests ? 6 : 2, (d.requests / max) * 100)}%` }}
            transition={{ delay: i * 0.02, type: "spring", stiffness: 140, damping: 18 }}
            style={{ opacity: d.requests ? 1 : 0.25 }}
          />
          <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 rounded bg-ink-800 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-ink-100 group-hover:block">
            {d.date.slice(5)}: {d.requests}
          </span>
        </div>
      ))}
    </div>
  );
}
