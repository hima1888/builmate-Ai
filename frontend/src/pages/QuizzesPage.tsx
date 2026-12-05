import { motion } from "motion/react";
import {
  ArrowLeft,
  CheckCircle2,
  ListChecks,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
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
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { toast } from "@/lib/toast";
import {
  useCreateQuiz,
  useDeleteQuiz,
  useFiles,
  useQuiz,
  useQuizzes,
  useSubmitQuiz,
  type QuizRequest,
} from "@/services/workspace";
import type { Quiz } from "@/types/workspace";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/** Inline Markdown (code in questions/options) without block wrappers. */
function Inline({ text }: { text: string }) {
  return (
    <span className="prose-bm [&_p]:inline">
      <ReactMarkdown>{text}</ReactMarkdown>
    </span>
  );
}

export function QuizzesPage() {
  const { data: quizzes, isLoading } = useQuizzes();
  const del = useDeleteQuiz();

  return (
    <Page wide>
      <PageHeader
        icon={<ListChecks className="size-5" />}
        title="AI learning quizzes"
        description="Generate multiple-choice quizzes on any topic or from your notes, then see what to revise."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <QuizForm />
        </div>
        <div className="lg:col-span-3">
          <h2 className="text-sm font-semibold tracking-wide text-ink-400 uppercase">
            Your quizzes
          </h2>
          {isLoading ? (
            <CenteredSpinner />
          ) : quizzes?.length ? (
            <ul className="mt-3 space-y-2">
              {quizzes.map((q) => (
                <li key={q.id} className="group relative">
                  <Link
                    to={`/quizzes/${q.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 pr-12 shadow-soft transition hover:border-spark-400/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink-50">{q.title}</p>
                      <p className="mt-0.5 text-xs text-ink-400">
                        {q.total} questions · {q.difficulty} · {timeAgo(q.created_at)}
                      </p>
                    </div>
                    {q.score != null ? (
                      <Badge tone={q.score / q.total >= 0.6 ? "green" : "red"}>
                        {q.score}/{q.total}
                      </Badge>
                    ) : (
                      <Badge tone="spark">Not taken</Badge>
                    )}
                  </Link>
                  <button
                    onClick={() => {
                      if (!window.confirm(`Delete "${q.title}"?`)) return;
                      del.mutate(q.id, { onError: (e) => toast(e.message, "error") });
                    }}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1.5 text-ink-400 opacity-0 transition group-hover:opacity-100 hover:bg-ink-800 hover:text-red-500 focus:opacity-100 max-md:opacity-100"
                    aria-label={`Delete ${q.title}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-2xl border border-dashed border-ink-700 p-8 text-center text-sm text-ink-400">
              No quizzes yet. Generate one to test yourself.
            </p>
          )}
        </div>
      </div>
    </Page>
  );
}

function QuizForm() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const create = useCreateQuiz();
  const { data: files } = useFiles();
  const docs = files?.filter((f) => f.kind === "document" && f.has_text) ?? [];
  const [form, setForm] = useState<QuizRequest>({
    topic: "",
    difficulty: "medium",
    num_questions: 5,
    file_id: params.get("file") ?? undefined,
  });
  const set = <K extends keyof QuizRequest>(k: K, v: QuizRequest[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const selectedDoc = docs.find((d) => d.id === form.file_id);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const topic = form.topic.trim() || selectedDoc?.filename.replace(/\.[^.]+$/, "") || "";
    create.mutate(
      { ...form, topic, file_id: form.file_id || undefined },
      { onSuccess: (q) => navigate(`/quizzes/${q.id}`) },
    );
  };

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold text-ink-50">
        <Sparkles className="size-4 text-spark-400" /> New quiz
      </h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label="Topic" hint={selectedDoc ? "optional with a file" : undefined}>
          <Input
            required={!selectedDoc}
            minLength={2}
            maxLength={300}
            value={form.topic}
            onChange={(e) => set("topic", e.target.value)}
            placeholder="e.g. SQL joins, OOP in Java, Photosynthesis"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Difficulty">
            <Select
              value={form.difficulty}
              onChange={(e) => set("difficulty", e.target.value as QuizRequest["difficulty"])}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </Field>
          <Field label="Questions">
            <Select
              value={form.num_questions}
              onChange={(e) => set("num_questions", Number(e.target.value))}
            >
              {[3, 5, 8, 10, 15].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="From a document" hint="optional">
          <Select
            value={form.file_id ?? ""}
            onChange={(e) => set("file_id", e.target.value || undefined)}
          >
            <option value="">No document: use general knowledge</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.filename}
              </option>
            ))}
          </Select>
        </Field>
        {create.error && <ErrorNote>{create.error.message}</ErrorNote>}
        <Button type="submit" variant="primary" className="w-full" loading={create.isPending}>
          {create.isPending ? "Writing questions…" : "Generate quiz"}
        </Button>
      </form>
    </Card>
  );
}

export function QuizTakePage() {
  const { quizId } = useParams();
  const { data, isLoading, error } = useQuiz(quizId);
  if (error instanceof ApiError && error.status === 404) return <Navigate to="/quizzes" replace />;
  return (
    <Page>
      <Link
        to="/quizzes"
        className="inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-50"
      >
        <ArrowLeft className="size-4" /> All quizzes
      </Link>
      {isLoading || !data ? (
        error ? (
          <ErrorNote>{error.message}</ErrorNote>
        ) : (
          <CenteredSpinner />
        )
      ) : (
        <QuizRunner key={data.id} quiz={data} />
      )}
    </Page>
  );
}

function QuizRunner({ quiz }: { quiz: Quiz }) {
  const submit = useSubmitQuiz(quiz.id);
  const navigate = useNavigate();
  const done = quiz.submitted_at != null;
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    quiz.questions.map((q) => q.user_answer),
  );
  const answered = answers.filter((a) => a != null).length;
  const pct = quiz.score != null ? Math.round((quiz.score / quiz.total) * 100) : 0;
  const wrong = quiz.questions.filter((q) => done && q.user_answer !== q.correct_index);

  const onSubmit = () => {
    if (answered < quiz.questions.length) {
      const skip = quiz.questions.length - answered;
      if (!window.confirm(`${skip} question(s) unanswered. Submit anyway?`)) return;
    }
    submit.mutate(answers, {
      onSuccess: () => window.scrollTo({ top: 0 }),
      onError: (e) => toast(e.message, "error"),
    });
  };

  return (
    <>
      <div className="mt-4">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-50">{quiz.title}</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge>{quiz.difficulty}</Badge>
          <Badge>{quiz.total} questions</Badge>
        </div>
      </div>

      {done ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
          <Card className="mt-6 flex flex-col items-center p-6 text-center sm:flex-row sm:text-left">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-spark-400/10 text-spark-400">
              <Trophy className="size-8" />
            </div>
            <div className="mt-4 flex-1 sm:mt-0 sm:ml-5">
              <p className="text-3xl font-semibold text-ink-50">
                {quiz.score} / {quiz.total}{" "}
                <span className="text-lg font-normal text-ink-400">({pct}%)</span>
              </p>
              <p className="mt-1 text-sm text-ink-400">
                {pct >= 80
                  ? "Excellent work! You know this well."
                  : pct >= 60
                    ? "Good job. Review the explanations below to close the gaps."
                    : "Keep going. Read the explanations, then try a new quiz."}
              </p>
            </div>
            <div className="mt-4 flex gap-2 sm:mt-0">
              {wrong.length > 0 && (
                <Button
                  size="sm"
                  onClick={() =>
                    navigate(
                      `/chat?mode=learn&prompt=${encodeURIComponent(
                        `I got these quiz questions on "${quiz.topic}" wrong. Explain the concepts I'm missing:\n\n${wrong
                          .map((q) => `- ${q.question}`)
                          .join("\n")}`,
                      )}`,
                    )
                  }
                >
                  <MessageSquare className="size-3.5" /> Explain my mistakes
                </Button>
              )}
              <Button size="sm" variant="primary" onClick={() => navigate("/quizzes")}>
                <RotateCcw className="size-3.5" /> New quiz
              </Button>
            </div>
          </Card>
        </motion.div>
      ) : (
        <div className="sticky top-0 z-10 -mx-4 mt-4 bg-ink-950/85 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <ProgressBar value={(answered / quiz.total) * 100} className="flex-1" />
            <span className="text-xs text-ink-400">
              {answered}/{quiz.total} answered
            </span>
          </div>
        </div>
      )}

      <ol className="mt-4 space-y-4">
        {quiz.questions.map((q, qi) => {
          const chosen = done ? q.user_answer : answers[qi];
          const correct = done && q.user_answer === q.correct_index;
          return (
            <motion.li
              key={q.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(qi * 0.04, 0.4) }}
            >
              <Card className="p-5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 text-sm font-semibold text-spark-400">Q{qi + 1}</span>
                  <div className="flex-1 text-[15px] leading-7 font-medium text-ink-50">
                    <Inline text={q.question} />
                  </div>
                  {done &&
                    (correct ? (
                      <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="size-5 shrink-0 text-red-500" />
                    ))}
                </div>
                <div className="mt-4 grid gap-2">
                  {q.options.map((opt, oi) => {
                    const isChosen = chosen === oi;
                    const isRight = done && q.correct_index === oi;
                    const isWrongPick = done && isChosen && !isRight;
                    return (
                      <button
                        key={oi}
                        disabled={done}
                        onClick={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                          isRight
                            ? "border-emerald-500/50 bg-emerald-500/10"
                            : isWrongPick
                              ? "border-red-500/50 bg-red-500/10"
                              : isChosen
                                ? "border-spark-400/60 bg-spark-400/10"
                                : "border-ink-700 hover:border-ink-600 hover:bg-ink-850",
                          done && "cursor-default",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                            isChosen || isRight
                              ? "border-transparent bg-ink-100 text-ink-950"
                              : "border-ink-600 text-ink-400",
                          )}
                        >
                          {LETTERS[oi]}
                        </span>
                        <span className="pt-0.5 text-ink-100">
                          <Inline text={opt} />
                        </span>
                      </button>
                    );
                  })}
                </div>
                {done && q.explanation && (
                  <div className="mt-4 rounded-xl border border-ink-800 bg-ink-850 px-4 py-3 text-sm leading-6 text-ink-300">
                    <span className="font-semibold text-ink-50">
                      {correct ? "Why it's right: " : "Explanation: "}
                    </span>
                    <Inline text={q.explanation} />
                  </div>
                )}
              </Card>
            </motion.li>
          );
        })}
      </ol>

      {!done && (
        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={onSubmit} loading={submit.isPending}>
            Submit answers
          </Button>
        </div>
      )}
    </>
  );
}
