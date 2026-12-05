export type SkillLevel = "beginner" | "intermediate" | "advanced";
export type ProjectStatus = "idea" | "planning" | "building" | "testing" | "done";
export type Theme = "dark" | "light" | "system";

export interface Profile {
  id: string;
  email: string | null;
  display_name: string;
  institution: string;
  course: string;
  skill_level: SkillLevel;
  interests: string;
  skills: string;
}

export interface UserSettings {
  theme: Theme;
  response_length: "concise" | "balanced" | "detailed";
  explanation_level: SkillLevel;
  preferred_language: string;
  send_on_enter: boolean;
}

export interface Me {
  id: string;
  email: string | null;
  profile: Profile;
  settings: UserSettings;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  tech_stack: string;
  status: ProjectStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail extends Project {
  conversation_count: number;
  file_count: number;
}

export interface UploadedFile {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  kind: "document" | "image";
  page_count: number | null;
  project_id: string | null;
  created_at: string;
  has_text: boolean;
  warning: string | null;
}

export interface QuizQuestion {
  id: string;
  position: number;
  question: string;
  options: string[];
  correct_index: number | null;
  explanation: string | null;
  user_answer: number | null;
}

export interface QuizSummary {
  id: string;
  title: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
  score: number | null;
  total: number;
  submitted_at: string | null;
  created_at: string;
}

export interface Quiz extends QuizSummary {
  questions: QuizQuestion[];
}

export interface RoadmapWeek {
  week: number;
  focus: string;
  topics: string[];
  tasks: string[];
  resources: string[];
  milestone: string;
  done: boolean;
}

export interface Roadmap {
  id: string;
  goal: string;
  skill_level: SkillLevel;
  hours_per_week: number;
  duration_weeks: number;
  title: string;
  summary: string;
  weeks: RoadmapWeek[];
  created_at: string;
  updated_at: string;
}

export type RoadmapSummary = Pick<
  Roadmap,
  "id" | "title" | "goal" | "duration_weeks" | "weeks" | "created_at"
>;

export interface Usage {
  days: number;
  total_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  by_feature: Record<string, number>;
  daily: { date: string; requests: number; input_tokens: number; output_tokens: number }[];
}

export interface Dashboard {
  conversations: number;
  projects: number;
  quizzes_taken: number;
  average_quiz_score: number | null;
  roadmaps: number;
  roadmap_progress: number | null;
  files: number;
  requests_this_week: number;
}
