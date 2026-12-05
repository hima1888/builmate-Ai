import {
  BookOpen,
  Bug,
  Code2,
  FileSearch,
  FileText,
  GraduationCap,
  Lightbulb,
  ListChecks,
  Map,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import type { Mode } from "@/types/chat";

export interface ModeInfo {
  id: Mode;
  label: string;
  short: string;
  description: string;
  icon: LucideIcon;
  placeholder: string;
  starters: string[];
  /** Feature with its own page instead of (or as well as) chat. */
  page?: string;
}

export const MODES: ModeInfo[] = [
  {
    id: "general",
    label: "General mentor",
    short: "Mentor",
    description: "Ask anything about your studies or projects.",
    icon: MessageSquare,
    placeholder: "Ask BuildMate anything about your project or studies…",
    starters: [
      "How should I choose a final-year project?",
      "Compare React + FastAPI vs Next.js for a student chatbot. Which should I pick?",
    ],
  },
  {
    id: "ideas",
    label: "Project Idea Generator",
    short: "Ideas",
    description: "Ideas matched to your interests, skills and tech, with objectives and features.",
    icon: Lightbulb,
    placeholder: "Tell me your interests, skills and preferred technologies…",
    starters: [
      "Suggest 5 final-year project ideas in AI for healthcare, with tech stack and difficulty.",
      "I know Python and a little React. Give me 3 web project ideas I can build in 6 weeks.",
    ],
  },
  {
    id: "learn",
    label: "Programming Learning Assistant",
    short: "Learn",
    description: "Concepts explained simply with examples and practice exercises.",
    icon: GraduationCap,
    placeholder: "Which concept do you want to understand?",
    starters: [
      "Explain recursion with a simple example and 3 practice exercises.",
      "What are pointers in C? Explain like I'm a beginner.",
    ],
  },
  {
    id: "code",
    label: "AI Code Generator",
    short: "Code",
    description: "Working code in Python, Java, C, C++, JavaScript, HTML, CSS and SQL.",
    icon: Code2,
    placeholder: "Describe the program you need, and the language…",
    starters: [
      "Write a Python program for a student grade calculator with input validation.",
      "Create an SQL schema for a library management system with sample queries.",
    ],
  },
  {
    id: "debug",
    label: "Code Debugging Assistant",
    short: "Debug",
    description: "Find errors, understand why they happen, and get corrected code.",
    icon: Bug,
    placeholder: "Paste your code and the error message…",
    starters: [
      "Why does this Java code throw a NullPointerException?\n\n",
      "My Python loop never ends. Here is the code:\n\n",
    ],
  },
  {
    id: "docs",
    label: "Documentation Generator",
    short: "Docs",
    description: "Abstracts, objectives, requirements, architecture and README files.",
    icon: FileText,
    placeholder: "Which document do you need, and what is your project about?",
    starters: [
      "Write an abstract, introduction and objectives for my project: ",
      "Generate a README.md for my project with setup and usage sections. Project: ",
    ],
  },
  {
    id: "exam",
    label: "Exam & Viva Preparation",
    short: "Exam",
    description: "Likely questions, model answers, revision notes and viva practice.",
    icon: BookOpen,
    placeholder: "Which subject or project should we prepare for?",
    starters: [
      "Give me 10 important viva questions with answers for a machine learning project.",
      "Start a mock viva on Operating Systems. Ask me one question at a time.",
    ],
  },
  {
    id: "documents",
    label: "PDF & Document Analyzer",
    short: "Documents",
    description: "Upload PDF, DOCX or TXT files and ask questions about them.",
    icon: FileSearch,
    placeholder: "Attach a document, then ask a question about it…",
    starters: [
      "Summarise the attached document in 10 key points.",
      "Make revision notes and 5 likely exam questions from the attached file.",
    ],
  },
  {
    id: "quiz",
    label: "AI Learning Quiz",
    short: "Quiz",
    description: "Multiple-choice quizzes with scores and explanations.",
    icon: ListChecks,
    placeholder: "Which topic should I quiz you on?",
    starters: ["Quiz me on Python data structures, one question at a time."],
    page: "/quizzes",
  },
  {
    id: "roadmap",
    label: "Personalized Learning Roadmap",
    short: "Roadmap",
    description: "A week-by-week plan for your goal, level and study time.",
    icon: Map,
    placeholder: "What do you want to learn, and how much time do you have?",
    starters: ["I want to become a full-stack developer. I can study 8 hours a week."],
    page: "/roadmaps",
  },
];

export const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m])) as Record<Mode, ModeInfo>;

export const isMode = (v: string | null | undefined): v is Mode =>
  !!v && Object.prototype.hasOwnProperty.call(MODE_BY_ID, v);

/** The nine student features (everything except the general mentor). */
export const FEATURES = MODES.filter((m) => m.id !== "general");
