/** React Query hooks for profile, settings, projects, files, quizzes, roadmaps and usage. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch, apiJson } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type {
  Dashboard,
  Me,
  Profile,
  Project,
  ProjectDetail,
  Quiz,
  QuizSummary,
  Roadmap,
  RoadmapSummary,
  UploadedFile,
  Usage,
  UserSettings,
} from "@/types/workspace";

export const keys = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  usage: (days: number) => ["usage", days] as const,
  projects: ["projects"] as const,
  project: (id: string) => ["project", id] as const,
  files: (projectId?: string) => ["files", projectId ?? "all"] as const,
  quizzes: ["quizzes"] as const,
  quiz: (id: string) => ["quiz", id] as const,
  roadmaps: ["roadmaps"] as const,
  roadmap: (id: string) => ["roadmap", id] as const,
};

const invalidate = (...queryKeys: readonly (readonly unknown[])[]) =>
  Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));

// ---------------------------------------------------------------- me

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => apiFetch<Me>("/me") });

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (body: Partial<Profile>) => apiJson<Profile>("/me/profile", "PUT", body),
    onSuccess: (profile) =>
      queryClient.setQueryData<Me>(keys.me, (old) => (old ? { ...old, profile } : old)),
  });
}

export function useUpdateSettings() {
  return useMutation({
    mutationFn: (body: Partial<UserSettings>) => apiJson<UserSettings>("/me/settings", "PUT", body),
    onSuccess: (settings) =>
      queryClient.setQueryData<Me>(keys.me, (old) => (old ? { ...old, settings } : old)),
  });
}

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => apiFetch<Dashboard>("/me/dashboard") });

export const useUsage = (days = 14) =>
  useQuery({
    queryKey: keys.usage(days),
    queryFn: () => apiFetch<Usage>(`/me/usage?days=${days}`),
  });

// ---------------------------------------------------------------- projects

export const useProjects = () =>
  useQuery({ queryKey: keys.projects, queryFn: () => apiFetch<Project[]>("/projects") });

export const useProject = (id: string | undefined) =>
  useQuery({
    queryKey: keys.project(id ?? ""),
    queryFn: () => apiFetch<ProjectDetail>(`/projects/${id}`),
    enabled: !!id,
  });

export function useCreateProject() {
  return useMutation({
    mutationFn: (body: Partial<Project>) => apiJson<Project>("/projects", "POST", body),
    onSuccess: () => invalidate(keys.projects, keys.dashboard),
  });
}

export function useUpdateProject(id: string) {
  return useMutation({
    mutationFn: (body: Partial<Project>) => apiJson<Project>(`/projects/${id}`, "PATCH", body),
    onSuccess: (project) => {
      queryClient.setQueryData<ProjectDetail>(keys.project(id), (old) =>
        old ? { ...old, ...project } : old,
      );
      void invalidate(keys.projects);
    },
  });
}

export function useDeleteProject() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.projects, keys.dashboard, ["conversations"]),
  });
}

// ---------------------------------------------------------------- files

export const useFiles = (projectId?: string) =>
  useQuery({
    queryKey: keys.files(projectId),
    queryFn: () =>
      apiFetch<UploadedFile[]>(projectId ? `/files?project_id=${projectId}` : "/files"),
  });

export async function uploadFile(file: File, projectId?: string): Promise<UploadedFile> {
  const form = new FormData();
  form.append("file", file);
  if (projectId) form.append("project_id", projectId);
  const uploaded = await apiFetch<UploadedFile>("/files", { method: "POST", body: form });
  void invalidate(["files"], keys.dashboard);
  if (projectId) void invalidate(keys.project(projectId));
  return uploaded;
}

export function useDeleteFile() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/files/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(["files"], keys.dashboard, ["project"]),
  });
}

// ---------------------------------------------------------------- quizzes

export const useQuizzes = () =>
  useQuery({ queryKey: keys.quizzes, queryFn: () => apiFetch<QuizSummary[]>("/quizzes") });

export const useQuiz = (id: string | undefined) =>
  useQuery({
    queryKey: keys.quiz(id ?? ""),
    queryFn: () => apiFetch<Quiz>(`/quizzes/${id}`),
    enabled: !!id,
  });

export interface QuizRequest {
  topic: string;
  difficulty: "easy" | "medium" | "hard";
  num_questions: number;
  file_id?: string;
  project_id?: string;
}

export function useCreateQuiz() {
  return useMutation({
    mutationFn: (body: QuizRequest) => apiJson<Quiz>("/quizzes", "POST", body),
    onSuccess: (quiz) => {
      queryClient.setQueryData(keys.quiz(quiz.id), quiz);
      void invalidate(keys.quizzes, keys.dashboard, ["usage"]);
    },
  });
}

export function useSubmitQuiz(id: string) {
  return useMutation({
    mutationFn: (answers: (number | null)[]) =>
      apiJson<Quiz>(`/quizzes/${id}/submit`, "POST", { answers }),
    onSuccess: (quiz) => {
      queryClient.setQueryData(keys.quiz(id), quiz);
      void invalidate(keys.quizzes, keys.dashboard);
    },
  });
}

export function useDeleteQuiz() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/quizzes/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.quizzes, keys.dashboard),
  });
}

// ---------------------------------------------------------------- roadmaps

export const useRoadmaps = () =>
  useQuery({ queryKey: keys.roadmaps, queryFn: () => apiFetch<RoadmapSummary[]>("/roadmaps") });

export const useRoadmap = (id: string | undefined) =>
  useQuery({
    queryKey: keys.roadmap(id ?? ""),
    queryFn: () => apiFetch<Roadmap>(`/roadmaps/${id}`),
    enabled: !!id,
  });

export interface RoadmapRequest {
  goal: string;
  skill_level: "beginner" | "intermediate" | "advanced";
  hours_per_week: number;
  duration_weeks: number;
  focus: string;
}

export function useCreateRoadmap() {
  return useMutation({
    mutationFn: (body: RoadmapRequest) => apiJson<Roadmap>("/roadmaps", "POST", body),
    onSuccess: (roadmap) => {
      queryClient.setQueryData(keys.roadmap(roadmap.id), roadmap);
      void invalidate(keys.roadmaps, keys.dashboard, ["usage"]);
    },
  });
}

export function useToggleWeek(id: string) {
  return useMutation({
    mutationFn: ({ week, done }: { week: number; done: boolean }) =>
      apiJson<Roadmap>(`/roadmaps/${id}/weeks/${week}`, "PATCH", { done }),
    onMutate: ({ week, done }) => {
      // Tick immediately; the server response replaces it.
      queryClient.setQueryData<Roadmap>(keys.roadmap(id), (old) =>
        old ? { ...old, weeks: old.weeks.map((w) => (w.week === week ? { ...w, done } : w)) } : old,
      );
    },
    onSuccess: (roadmap) => {
      queryClient.setQueryData(keys.roadmap(id), roadmap);
      void invalidate(keys.roadmaps, keys.dashboard);
    },
    onError: () => invalidate(keys.roadmap(id)),
  });
}

export function useDeleteRoadmap() {
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/roadmaps/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.roadmaps, keys.dashboard),
  });
}
