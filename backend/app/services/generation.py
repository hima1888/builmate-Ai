"""Structured generation for quizzes and roadmaps (validated JSON from Claude)."""

from pydantic import BaseModel

from app.services.ai import claude_client
from app.services.ai.claude_client import ClaudeError, Usage

# ---------------------------------------------------------------- quiz


class GeneratedQuestion(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    explanation: str


class GeneratedQuiz(BaseModel):
    title: str
    questions: list[GeneratedQuestion]


QUIZ_SYSTEM = (
    "You write accurate multiple-choice quizzes for students. Each question has exactly four "
    "plausible options with exactly one correct answer, given by its zero-based correct_index. "
    "Vary which position holds the correct answer. Each explanation says why the correct answer "
    "is right and why the most tempting wrong option is wrong. Use Markdown inline code for code "
    "in questions or options."
)


async def generate_quiz(
    topic: str,
    difficulty: str,
    count: int,
    *,
    source_text: str | None = None,
    usage: Usage | None = None,
) -> GeneratedQuiz:
    prompt = (
        f"Write a {difficulty} multiple-choice quiz with exactly {count} questions on: {topic}\n"
        "Give the quiz a short title."
    )
    if source_text:
        prompt += (
            "\n\nBase the questions only on this study material:\n"
            f"<material>\n{source_text[:100_000]}\n</material>"
        )
    quiz = await claude_client.generate_structured(
        prompt, GeneratedQuiz, system=QUIZ_SYSTEM, usage=usage
    )
    valid = [
        q
        for q in quiz.questions
        if len(q.options) >= 2 and 0 <= q.correct_index < len(q.options) and q.question.strip()
    ]
    if not valid:
        raise ClaudeError("The quiz couldn't be generated. Please try again.")
    quiz.questions = valid[:count]
    return quiz


# ---------------------------------------------------------------- roadmap


class GeneratedWeek(BaseModel):
    week: int
    focus: str
    topics: list[str]
    tasks: list[str]
    resources: list[str]
    milestone: str


class GeneratedRoadmap(BaseModel):
    title: str
    summary: str
    weeks: list[GeneratedWeek]


ROADMAP_SYSTEM = (
    "You are an expert study planner for students. Build realistic, week-by-week learning "
    "roadmaps that fit the student's available hours. Each week has a focus, 3-6 topics, 2-5 "
    "concrete practice tasks, 1-3 free and well-known resources (official documentation, "
    "freeCodeCamp, MDN, CS50, etc., by name), and a milestone the student can show. Include "
    "review or project weeks where helpful. Never invent URLs."
)


async def generate_roadmap(
    goal: str,
    skill_level: str,
    hours_per_week: int,
    weeks: int,
    focus: str = "",
    *,
    usage: Usage | None = None,
) -> GeneratedRoadmap:
    prompt = (
        f"Goal: {goal}\nCurrent level: {skill_level}\n"
        f"Study time: {hours_per_week} hours per week\nDuration: exactly {weeks} weeks\n"
    )
    if focus:
        prompt += f"Extra preferences: {focus}\n"
    prompt += "Create the roadmap with one entry per week, numbered from 1."
    roadmap = await claude_client.generate_structured(
        prompt, GeneratedRoadmap, system=ROADMAP_SYSTEM, usage=usage
    )
    if not roadmap.weeks:
        raise ClaudeError("The roadmap couldn't be generated. Please try again.")
    for i, w in enumerate(roadmap.weeks[:weeks], start=1):
        w.week = i
    roadmap.weeks = roadmap.weeks[:weeks]
    return roadmap
