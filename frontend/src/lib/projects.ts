import type { ProjectStatus } from "@/types/workspace";

export const STATUSES: { id: ProjectStatus; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "planning", label: "Planning" },
  { id: "building", label: "Building" },
  { id: "testing", label: "Testing" },
  { id: "done", label: "Done" },
];
