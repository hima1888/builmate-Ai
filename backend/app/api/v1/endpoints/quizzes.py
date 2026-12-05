import uuid

from fastapi import APIRouter, HTTPException, Response, status

from app.api.deps import CurrentUser, DbSession, SessionMaker
from app.core.rate_limit import GenerateLimit
from app.db.base import utcnow
from app.models import Quiz, QuizQuestion
from app.repositories import workspace as ws
from app.schemas.workspace import QuizCreate, QuizOut, QuizQuestionOut, QuizSubmit, QuizSummary
from app.services import generation
from app.services.ai.claude_client import ClaudeError, Usage

router = APIRouter()


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Quiz not found.")


def _out(quiz: Quiz) -> QuizOut:
    revealed = quiz.submitted_at is not None
    return QuizOut(
        **QuizSummary.model_validate(quiz).model_dump(),
        questions=[
            QuizQuestionOut(
                id=q.id,
                position=q.position,
                question=q.question,
                options=q.options,
                # Answers stay on the server until the quiz is submitted.
                correct_index=q.correct_index if revealed else None,
                explanation=q.explanation if revealed else None,
                user_answer=q.user_answer,
            )
            for q in quiz.questions
        ],
    )


@router.get("", response_model=list[QuizSummary])
async def list_quizzes(user: CurrentUser, db: DbSession):  # type: ignore[no-untyped-def]
    return await ws.list_quizzes(db, user.id)


@router.post("", response_model=QuizOut, status_code=status.HTTP_201_CREATED)
async def create_quiz(
    body: QuizCreate, user: CurrentUser, sm: SessionMaker, _: GenerateLimit
) -> QuizOut:
    source_text = None
    async with sm() as db:
        if body.project_id and await ws.get_project(db, user.id, body.project_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found.")
        if body.file_id:
            f = await ws.get_file(db, user.id, body.file_id)
            if f is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found.")
            if not f.extracted_text:
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "That file has no readable text."
                )
            source_text = f.extracted_text

    # No DB connection is held while Claude works.
    usage = Usage()
    try:
        generated = await generation.generate_quiz(
            body.topic.strip(),
            body.difficulty,
            body.num_questions,
            source_text=source_text,
            usage=usage,
        )
    except ClaudeError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e

    async with sm() as db:
        quiz = Quiz(
            user_id=user.id,
            project_id=body.project_id,
            topic=body.topic.strip(),
            difficulty=body.difficulty,
            title=generated.title[:300] or body.topic,
            total=len(generated.questions),
        )
        quiz.questions = [
            QuizQuestion(
                position=i,
                question=q.question,
                options=q.options,
                correct_index=q.correct_index,
                explanation=q.explanation,
            )
            for i, q in enumerate(generated.questions)
        ]
        db.add(quiz)
        if usage.model:
            await ws.record_usage(
                db, user.id, "quiz", usage.model, usage.input_tokens, usage.output_tokens,
                usage.cache_read_tokens,
            )  # fmt: skip
        await db.commit()
        loaded = await ws.get_quiz(db, user.id, quiz.id)
        assert loaded is not None
        return _out(loaded)


@router.get("/{quiz_id}", response_model=QuizOut)
async def get_quiz(quiz_id: uuid.UUID, user: CurrentUser, db: DbSession) -> QuizOut:
    quiz = await ws.get_quiz(db, user.id, quiz_id)
    if quiz is None:
        raise _not_found()
    return _out(quiz)


@router.post("/{quiz_id}/submit", response_model=QuizOut)
async def submit_quiz(
    quiz_id: uuid.UUID, body: QuizSubmit, user: CurrentUser, db: DbSession
) -> QuizOut:
    quiz = await ws.get_quiz(db, user.id, quiz_id)
    if quiz is None:
        raise _not_found()
    if quiz.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This quiz was already submitted.")
    if len(body.answers) != len(quiz.questions):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Expected {len(quiz.questions)} answers, got {len(body.answers)}.",
        )
    score = 0
    for q, answer in zip(quiz.questions, body.answers, strict=True):
        if answer is not None and not 0 <= answer < len(q.options):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid answer index.")
        q.user_answer = answer
        score += int(answer == q.correct_index)
    quiz.score = score
    quiz.submitted_at = utcnow()
    await db.commit()
    return _out(quiz)


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_quiz(quiz_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    if not await ws.delete_quiz(db, user.id, quiz_id):
        raise _not_found()
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
