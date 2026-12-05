import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sse_starlette.sse import EventSourceResponse

from app.api.deps import CurrentUser, SessionMaker
from app.core.rate_limit import ChatLimit
from app.schemas.chat import ChatRequest
from app.services.ai.claude_client import ClaudeError
from app.services.chat_service import (
    ChatRequestError,
    ConversationNotFoundError,
    prepare_turn,
    stream_and_save,
)
from app.services.storage import Storage, StorageNotConfiguredError, get_storage

router = APIRouter()


def optional_storage() -> Storage | None:
    """Storage if configured; chats without image attachments work without it."""
    try:
        return get_storage()
    except StorageNotConfiguredError:
        return None


@router.post("/stream")
async def chat_stream(
    body: ChatRequest,
    user: CurrentUser,
    sm: SessionMaker,
    _: ChatLimit,
    storage: Annotated[Storage | None, Depends(optional_storage)],
) -> EventSourceResponse:
    """Save the user's message, then stream the assistant reply as Server-Sent Events.

    Events, in order:
    - `meta`  {"conversation_id", "title", "is_new", "mode", "user_message_id",
               "removed_message_ids"}
    - `delta` {"text": str}  (repeated)
    - `done`  {}  or  `error` {"message": str}
    """
    async with sm() as db:
        try:
            turn = await prepare_turn(db, user, body, storage)
        except ConversationNotFoundError as e:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found.") from e
        except ChatRequestError as e:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from e

    async def events() -> AsyncIterator[dict[str, str]]:
        meta = {
            "conversation_id": str(turn.conversation_id),
            "title": turn.title,
            "is_new": turn.is_new,
            "mode": turn.mode,
            "user_message_id": str(turn.user_message_id) if turn.user_message_id else None,
            "removed_message_ids": [str(i) for i in turn.removed_message_ids],
        }
        yield {"event": "meta", "data": json.dumps(meta)}
        try:
            async for text in stream_and_save(sm, turn):
                yield {"event": "delta", "data": json.dumps({"text": text})}
            yield {"event": "done", "data": "{}"}
        except ClaudeError as e:
            yield {"event": "error", "data": json.dumps({"message": str(e)})}

    return EventSourceResponse(events())
