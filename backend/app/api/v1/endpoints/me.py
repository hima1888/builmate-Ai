"""The signed-in user: profile, settings, usage and dashboard numbers."""

from collections import defaultdict
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.db.base import utcnow
from app.models import Conversation, Project, UploadedFile
from app.repositories import workspace as ws
from app.schemas.workspace import (
    DashboardOut,
    MeOut,
    ProfileOut,
    ProfileUpdate,
    SettingsOut,
    SettingsUpdate,
    UsageDay,
    UsageOut,
)

router = APIRouter()


@router.get("", response_model=MeOut)
async def get_me(user: CurrentUser, db: DbSession) -> MeOut:
    profile = await ws.get_or_create_profile(db, user.id, user.email)
    settings = await ws.get_or_create_settings(db, user.id)
    await db.commit()
    return MeOut(
        id=user.id,
        email=user.email,
        profile=ProfileOut.model_validate(profile),
        settings=SettingsOut.model_validate(settings),
    )


@router.put("/profile", response_model=ProfileOut)
async def update_profile(body: ProfileUpdate, user: CurrentUser, db: DbSession) -> ProfileOut:
    profile = await ws.get_or_create_profile(db, user.id, user.email)
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(profile, key, value.strip() if isinstance(value, str) else value)
    await db.commit()
    return ProfileOut.model_validate(profile)


@router.put("/settings", response_model=SettingsOut)
async def update_settings(body: SettingsUpdate, user: CurrentUser, db: DbSession) -> SettingsOut:
    settings = await ws.get_or_create_settings(db, user.id)
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(settings, key, value)
    await db.commit()
    return SettingsOut.model_validate(settings)


@router.get("/usage", response_model=UsageOut)
async def get_usage(
    user: CurrentUser, db: DbSession, days: Annotated[int, Query(ge=1, le=90)] = 14
) -> UsageOut:
    records = await ws.usage_since(db, user.id, days)
    by_feature: dict[str, int] = defaultdict(int)
    daily: dict[str, UsageDay] = {}
    today = utcnow().date()
    for i in range(days - 1, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        daily[d] = UsageDay(date=d, requests=0, input_tokens=0, output_tokens=0)
    for r in records:
        by_feature[r.feature.split(":")[-1]] += 1
        day = daily.get(r.created_at.date().isoformat())
        if day is not None:
            day.requests += 1
            day.input_tokens += r.input_tokens + r.cache_read_tokens
            day.output_tokens += r.output_tokens
    return UsageOut(
        days=days,
        total_requests=len(records),
        total_input_tokens=sum(r.input_tokens + r.cache_read_tokens for r in records),
        total_output_tokens=sum(r.output_tokens for r in records),
        by_feature=dict(by_feature),
        daily=list(daily.values()),
    )


@router.get("/dashboard", response_model=DashboardOut)
async def get_dashboard(user: CurrentUser, db: DbSession) -> DashboardOut:
    quizzes = await ws.list_quizzes(db, user.id)
    taken = [q for q in quizzes if q.score is not None and q.total]
    roadmaps = await ws.list_roadmaps(db, user.id)
    weeks = [w for r in roadmaps for w in r.weeks]
    return DashboardOut(
        conversations=await ws.count_rows(db, Conversation, user.id),
        projects=await ws.count_rows(db, Project, user.id),
        quizzes_taken=len(taken),
        average_quiz_score=(
            round(sum(q.score / q.total for q in taken) / len(taken) * 100, 1)  # type: ignore[operator]
            if taken
            else None
        ),
        roadmaps=len(roadmaps),
        roadmap_progress=(
            round(sum(1 for w in weeks if w.get("done")) / len(weeks) * 100, 1) if weeks else None
        ),
        files=await ws.count_rows(db, UploadedFile, user.id),
        requests_this_week=len(await ws.usage_since(db, user.id, 7)),
    )
