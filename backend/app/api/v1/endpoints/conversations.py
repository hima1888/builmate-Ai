import uuid
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.api.deps import CurrentUser, DbSession
from app.repositories import conversations as repo
from app.repositories import workspace as ws
from app.schemas.chat import ConversationDetail, ConversationSummary, ConversationUpdate

router = APIRouter()


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.")


@router.get("", response_model=list[ConversationSummary])
async def list_conversations(  # type: ignore[no-untyped-def]
    user: CurrentUser,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=200)] = None,
    project_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
):
    return await repo.list_for_user(db, user.id, q=q, project_id=project_id, limit=limit)


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(  # type: ignore[no-untyped-def]
    conversation_id: uuid.UUID, user: CurrentUser, db: DbSession
):
    conv = await repo.get_for_user(db, user.id, conversation_id, with_messages=True)
    if conv is None:
        raise _not_found()
    return conv


@router.patch("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def update_conversation(
    conversation_id: uuid.UUID, body: ConversationUpdate, user: CurrentUser, db: DbSession
) -> Response:
    values: dict[str, Any] = {}
    if body.title is not None:
        values["title"] = body.title.strip()
    if body.project_id is not None:
        if await ws.get_project(db, user.id, body.project_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found.")
        values["project_id"] = body.project_id
    elif body.clear_project:
        values["project_id"] = None
    if not values:
        if await repo.get_for_user(db, user.id, conversation_id) is None:
            raise _not_found()
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    if not await repo.update_fields(db, user.id, conversation_id, **values):
        raise _not_found()
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> Response:
    if not await repo.delete_for_user(db, user.id, conversation_id):
        raise _not_found()
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
