"""Database access for projects, files, quizzes, roadmaps, profiles, settings and usage.

Every function takes the owner's id and filters on it.
"""

import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.base import utcnow
from app.models import (
    Conversation,
    Profile,
    Project,
    Quiz,
    QuizQuestion,
    Roadmap,
    UploadedFile,
    UsageRecord,
    UserSettings,
)

# ---------------------------------------------------------------- profile & settings


async def get_or_create_profile(db: AsyncSession, user_id: uuid.UUID, email: str | None) -> Profile:
    profile = await db.get(Profile, user_id)
    if profile is None:
        default_name = (email or "").split("@")[0][:100]
        profile = Profile(id=user_id, email=email, display_name=default_name)
        db.add(profile)
        await db.flush()
    elif email and profile.email != email:
        profile.email = email
    return profile


async def get_or_create_settings(db: AsyncSession, user_id: uuid.UUID) -> UserSettings:
    settings = await db.get(UserSettings, user_id)
    if settings is None:
        settings = UserSettings(user_id=user_id)
        db.add(settings)
        await db.flush()
    return settings


async def find_profile(db: AsyncSession, user_id: uuid.UUID) -> Profile | None:
    return await db.get(Profile, user_id)


async def find_settings(db: AsyncSession, user_id: uuid.UUID) -> UserSettings | None:
    return await db.get(UserSettings, user_id)


# ---------------------------------------------------------------- projects


async def list_projects(db: AsyncSession, user_id: uuid.UUID) -> list[Project]:
    stmt = (
        select(Project)
        .where(Project.user_id == user_id)
        .order_by(Project.updated_at.desc(), Project.created_at.desc())
    )
    return list((await db.scalars(stmt)).all())


async def get_project(
    db: AsyncSession, user_id: uuid.UUID, project_id: uuid.UUID
) -> Project | None:
    return await db.scalar(
        select(Project).where(Project.id == project_id, Project.user_id == user_id)
    )


async def create_project(db: AsyncSession, user_id: uuid.UUID, **values: Any) -> Project:
    project = Project(user_id=user_id, **values)
    db.add(project)
    await db.flush()
    return project


async def update_project(project: Project, **values: Any) -> Project:
    for key, value in values.items():
        setattr(project, key, value)
    project.updated_at = utcnow()
    return project


async def delete_project(db: AsyncSession, user_id: uuid.UUID, project_id: uuid.UUID) -> bool:
    # Keep the chats, files and quizzes; just unlink them (also done by FK on Postgres).
    for model in (Conversation, UploadedFile, Quiz):
        await db.execute(
            update(model)
            .where(model.project_id == project_id, model.user_id == user_id)  # type: ignore[attr-defined]
            .values(project_id=None)
        )
    result = await db.execute(
        delete(Project).where(Project.id == project_id, Project.user_id == user_id)
    )
    return result.rowcount > 0  # type: ignore[attr-defined]


async def project_counts(db: AsyncSession, project_id: uuid.UUID) -> dict[str, int]:
    conv = await db.scalar(
        select(func.count()).select_from(Conversation).where(Conversation.project_id == project_id)
    )
    files = await db.scalar(
        select(func.count()).select_from(UploadedFile).where(UploadedFile.project_id == project_id)
    )
    return {"conversations": conv or 0, "files": files or 0}


# ---------------------------------------------------------------- files


async def list_files(
    db: AsyncSession, user_id: uuid.UUID, project_id: uuid.UUID | None = None
) -> list[UploadedFile]:
    stmt = select(UploadedFile).where(UploadedFile.user_id == user_id)
    if project_id is not None:
        stmt = stmt.where(UploadedFile.project_id == project_id)
    return list((await db.scalars(stmt.order_by(UploadedFile.created_at.desc()))).all())


async def get_file(db: AsyncSession, user_id: uuid.UUID, file_id: uuid.UUID) -> UploadedFile | None:
    return await db.scalar(
        select(UploadedFile).where(UploadedFile.id == file_id, UploadedFile.user_id == user_id)
    )


async def get_files(
    db: AsyncSession, user_id: uuid.UUID, file_ids: list[uuid.UUID]
) -> list[UploadedFile]:
    if not file_ids:
        return []
    rows = (
        await db.scalars(
            select(UploadedFile).where(
                UploadedFile.id.in_(file_ids), UploadedFile.user_id == user_id
            )
        )
    ).all()
    by_id = {f.id: f for f in rows}
    return [by_id[i] for i in file_ids if i in by_id]


async def delete_file(db: AsyncSession, user_id: uuid.UUID, file_id: uuid.UUID) -> None:
    await db.execute(
        delete(UploadedFile).where(UploadedFile.id == file_id, UploadedFile.user_id == user_id)
    )


# ---------------------------------------------------------------- quizzes


async def list_quizzes(db: AsyncSession, user_id: uuid.UUID) -> list[Quiz]:
    stmt = select(Quiz).where(Quiz.user_id == user_id).order_by(Quiz.created_at.desc())
    return list((await db.scalars(stmt)).all())


async def get_quiz(db: AsyncSession, user_id: uuid.UUID, quiz_id: uuid.UUID) -> Quiz | None:
    return await db.scalar(
        select(Quiz)
        .where(Quiz.id == quiz_id, Quiz.user_id == user_id)
        .options(selectinload(Quiz.questions))
    )


async def delete_quiz(db: AsyncSession, user_id: uuid.UUID, quiz_id: uuid.UUID) -> bool:
    owned = select(Quiz.id).where(Quiz.id == quiz_id, Quiz.user_id == user_id)
    await db.execute(delete(QuizQuestion).where(QuizQuestion.quiz_id.in_(owned)))
    result = await db.execute(delete(Quiz).where(Quiz.id == quiz_id, Quiz.user_id == user_id))
    return result.rowcount > 0  # type: ignore[attr-defined]


# ---------------------------------------------------------------- roadmaps


async def list_roadmaps(db: AsyncSession, user_id: uuid.UUID) -> list[Roadmap]:
    stmt = select(Roadmap).where(Roadmap.user_id == user_id).order_by(Roadmap.created_at.desc())
    return list((await db.scalars(stmt)).all())


async def get_roadmap(
    db: AsyncSession, user_id: uuid.UUID, roadmap_id: uuid.UUID
) -> Roadmap | None:
    return await db.scalar(
        select(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
    )


async def delete_roadmap(db: AsyncSession, user_id: uuid.UUID, roadmap_id: uuid.UUID) -> bool:
    result = await db.execute(
        delete(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
    )
    return result.rowcount > 0  # type: ignore[attr-defined]


# ---------------------------------------------------------------- usage


async def record_usage(
    db: AsyncSession,
    user_id: uuid.UUID,
    feature: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
    cache_read_tokens: int,
) -> None:
    db.add(
        UsageRecord(
            user_id=user_id,
            feature=feature,
            model=model or "unknown",
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cache_read_tokens=cache_read_tokens,
        )
    )
    await db.flush()


async def usage_since(db: AsyncSession, user_id: uuid.UUID, days: int) -> list[UsageRecord]:
    since: datetime = utcnow() - timedelta(days=days)
    stmt = (
        select(UsageRecord)
        .where(UsageRecord.user_id == user_id, UsageRecord.created_at >= since)
        .order_by(UsageRecord.created_at)
    )
    return list((await db.scalars(stmt)).all())


async def count_rows(db: AsyncSession, model: Any, user_id: uuid.UUID) -> int:
    return (
        await db.scalar(select(func.count()).select_from(model).where(model.user_id == user_id))
        or 0
    )
