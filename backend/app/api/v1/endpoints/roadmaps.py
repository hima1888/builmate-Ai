import uuid

from fastapi import APIRouter, HTTPException, Response, status

from app.api.deps import CurrentUser, DbSession, SessionMaker
from app.core.rate_limit import GenerateLimit
from app.db.base import utcnow
from app.models import Roadmap
from app.repositories import workspace as ws
from app.schemas.workspace import RoadmapCreate, RoadmapOut, RoadmapSummary, RoadmapWeekUpdate
from app.services import generation
from app.services.ai.claude_client import ClaudeError, Usage

router = APIRouter()


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Roadmap not found.")


@router.get("", response_model=list[RoadmapSummary])
async def list_roadmaps(user: CurrentUser, db: DbSession):  # type: ignore[no-untyped-def]
    return await ws.list_roadmaps(db, user.id)


@router.post("", response_model=RoadmapOut, status_code=status.HTTP_201_CREATED)
async def create_roadmap(  # type: ignore[no-untyped-def]
    body: RoadmapCreate, user: CurrentUser, sm: SessionMaker, _: GenerateLimit
):
    usage = Usage()
    try:
        generated = await generation.generate_roadmap(
            body.goal.strip(),
            body.skill_level,
            body.hours_per_week,
            body.duration_weeks,
            body.focus.strip(),
            usage=usage,
        )
    except ClaudeError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e

    async with sm() as db:
        roadmap = Roadmap(
            user_id=user.id,
            goal=body.goal.strip(),
            skill_level=body.skill_level,
            hours_per_week=body.hours_per_week,
            duration_weeks=len(generated.weeks),
            title=generated.title[:300] or body.goal[:300],
            summary=generated.summary,
            weeks=[{**w.model_dump(), "done": False} for w in generated.weeks],
        )
        db.add(roadmap)
        if usage.model:
            await ws.record_usage(
                db, user.id, "roadmap", usage.model, usage.input_tokens, usage.output_tokens,
                usage.cache_read_tokens,
            )  # fmt: skip
        await db.commit()
        return roadmap


@router.get("/{roadmap_id}", response_model=RoadmapOut)
async def get_roadmap(roadmap_id: uuid.UUID, user: CurrentUser, db: DbSession):  # type: ignore[no-untyped-def]
    roadmap = await ws.get_roadmap(db, user.id, roadmap_id)
    if roadmap is None:
        raise _not_found()
    return roadmap


@router.patch("/{roadmap_id}/weeks/{week}", response_model=RoadmapOut)
async def update_week(  # type: ignore[no-untyped-def]
    roadmap_id: uuid.UUID, week: int, body: RoadmapWeekUpdate, user: CurrentUser, db: DbSession
):
    roadmap = await ws.get_roadmap(db, user.id, roadmap_id)
    if roadmap is None:
        raise _not_found()
    if not 1 <= week <= len(roadmap.weeks):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Week not found.")
    # Reassign the list so SQLAlchemy sees the JSON change.
    weeks = [dict(w) for w in roadmap.weeks]
    weeks[week - 1]["done"] = body.done
    roadmap.weeks = weeks
    roadmap.updated_at = utcnow()
    await db.commit()
    return roadmap


@router.delete("/{roadmap_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_roadmap(roadmap_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    if not await ws.delete_roadmap(db, user.id, roadmap_id):
        raise _not_found()
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
