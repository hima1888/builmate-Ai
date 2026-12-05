import uuid
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UTCDateTime

SkillLevel = Literal["beginner", "intermediate", "advanced"]
ProjectStatus = Literal["idea", "planning", "building", "testing", "done"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------- profile & settings


class ProfileOut(ORM):
    id: uuid.UUID
    email: str | None
    display_name: str
    institution: str
    course: str
    skill_level: str
    interests: str
    skills: str


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=100)
    institution: str | None = Field(default=None, max_length=200)
    course: str | None = Field(default=None, max_length=200)
    skill_level: SkillLevel | None = None
    interests: str | None = Field(default=None, max_length=2000)
    skills: str | None = Field(default=None, max_length=2000)


class SettingsOut(ORM):
    theme: Literal["dark", "light", "system"]
    response_length: Literal["concise", "balanced", "detailed"]
    explanation_level: SkillLevel
    preferred_language: str
    send_on_enter: bool


class SettingsUpdate(BaseModel):
    theme: Literal["dark", "light", "system"] | None = None
    response_length: Literal["concise", "balanced", "detailed"] | None = None
    explanation_level: SkillLevel | None = None
    preferred_language: str | None = Field(default=None, max_length=30)
    send_on_enter: bool | None = None


class MeOut(BaseModel):
    id: uuid.UUID
    email: str | None
    profile: ProfileOut
    settings: SettingsOut


# ---------------------------------------------------------------- projects


class ProjectCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=10_000)
    tech_stack: str = Field(default="", max_length=500)
    status: ProjectStatus = "idea"
    notes: str = Field(default="", max_length=50_000)


class ProjectUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    tech_stack: str | None = Field(default=None, max_length=500)
    status: ProjectStatus | None = None
    notes: str | None = Field(default=None, max_length=50_000)


class ProjectOut(ORM):
    id: uuid.UUID
    title: str
    description: str
    tech_stack: str
    status: str
    notes: str
    created_at: UTCDateTime
    updated_at: UTCDateTime


class ProjectDetail(ProjectOut):
    conversation_count: int
    file_count: int


# ---------------------------------------------------------------- files


class FileOut(ORM):
    id: uuid.UUID
    filename: str
    content_type: str
    size_bytes: int
    kind: Literal["document", "image"]
    page_count: int | None
    project_id: uuid.UUID | None
    created_at: UTCDateTime
    has_text: bool = False
    warning: str | None = None


# ---------------------------------------------------------------- quizzes


class QuizCreate(BaseModel):
    topic: str = Field(min_length=2, max_length=300)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    num_questions: int = Field(default=5, ge=3, le=15)
    project_id: uuid.UUID | None = None
    # Optional uploaded document to base the questions on.
    file_id: uuid.UUID | None = None


class QuizQuestionOut(BaseModel):
    id: uuid.UUID
    position: int
    question: str
    options: list[str]
    # Only filled in after the quiz is submitted.
    correct_index: int | None = None
    explanation: str | None = None
    user_answer: int | None = None


class QuizSummary(ORM):
    id: uuid.UUID
    title: str
    topic: str
    difficulty: str
    score: int | None
    total: int
    submitted_at: UTCDateTime | None
    created_at: UTCDateTime


class QuizOut(QuizSummary):
    questions: list[QuizQuestionOut]


class QuizSubmit(BaseModel):
    # One entry per question, in order; null = skipped.
    answers: list[int | None] = Field(max_length=15)


# ---------------------------------------------------------------- roadmaps


class RoadmapCreate(BaseModel):
    goal: str = Field(min_length=3, max_length=500)
    skill_level: SkillLevel = "beginner"
    hours_per_week: int = Field(default=6, ge=1, le=60)
    duration_weeks: int = Field(default=8, ge=1, le=26)
    focus: str = Field(default="", max_length=500)


class RoadmapWeekUpdate(BaseModel):
    done: bool


class RoadmapOut(ORM):
    id: uuid.UUID
    goal: str
    skill_level: str
    hours_per_week: int
    duration_weeks: int
    title: str
    summary: str
    weeks: list[dict[str, Any]]
    created_at: UTCDateTime
    updated_at: UTCDateTime


class RoadmapSummary(ORM):
    id: uuid.UUID
    title: str
    goal: str
    duration_weeks: int
    weeks: list[dict[str, Any]]
    created_at: UTCDateTime


# ---------------------------------------------------------------- usage & dashboard


class UsageDay(BaseModel):
    date: str
    requests: int
    input_tokens: int
    output_tokens: int


class UsageOut(BaseModel):
    days: int
    total_requests: int
    total_input_tokens: int
    total_output_tokens: int
    by_feature: dict[str, int]
    daily: list[UsageDay]


class DashboardOut(BaseModel):
    conversations: int
    projects: int
    quizzes_taken: int
    average_quiz_score: float | None
    roadmaps: int
    roadmap_progress: float | None
    files: int
    requests_this_week: int
