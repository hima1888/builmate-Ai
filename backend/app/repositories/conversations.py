"""Database access for conversations and messages. Every query is scoped to the owner."""

import uuid
from typing import Any

from sqlalchemy import delete, exists, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.base import utcnow
from app.models import Conversation, Message


def _like(q: str) -> str:
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


async def list_for_user(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    q: str | None = None,
    project_id: uuid.UUID | None = None,
    limit: int = 100,
) -> list[Conversation]:
    stmt = select(Conversation).where(Conversation.user_id == user_id)
    if project_id is not None:
        stmt = stmt.where(Conversation.project_id == project_id)
    if q:
        pattern = _like(q.strip())
        in_messages = exists().where(
            Message.conversation_id == Conversation.id,
            Message.content.ilike(pattern, escape="\\"),
        )
        stmt = stmt.where(or_(Conversation.title.ilike(pattern, escape="\\"), in_messages))
    stmt = stmt.order_by(Conversation.updated_at.desc(), Conversation.created_at.desc()).limit(
        limit
    )
    return list((await db.scalars(stmt)).all())


async def get_for_user(
    db: AsyncSession, user_id: uuid.UUID, conversation_id: uuid.UUID, *, with_messages: bool = False
) -> Conversation | None:
    stmt = select(Conversation).where(
        Conversation.id == conversation_id, Conversation.user_id == user_id
    )
    if with_messages:
        stmt = stmt.options(selectinload(Conversation.messages))
    return await db.scalar(stmt)


async def create(
    db: AsyncSession,
    user_id: uuid.UUID,
    title: str,
    *,
    mode: str = "general",
    project_id: uuid.UUID | None = None,
) -> Conversation:
    conv = Conversation(user_id=user_id, title=title, mode=mode, project_id=project_id)
    db.add(conv)
    await db.flush()
    return conv


async def update_fields(
    db: AsyncSession, user_id: uuid.UUID, conversation_id: uuid.UUID, **values: Any
) -> bool:
    result = await db.execute(
        update(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .values(**values, updated_at=utcnow())
    )
    return result.rowcount > 0  # type: ignore[attr-defined]


async def rename(
    db: AsyncSession, user_id: uuid.UUID, conversation_id: uuid.UUID, title: str
) -> bool:
    return await update_fields(db, user_id, conversation_id, title=title)


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, conversation_id: uuid.UUID) -> bool:
    # Delete messages explicitly too, so this also works where FK cascades are off (e.g. SQLite).
    owned = select(Conversation.id).where(
        Conversation.id == conversation_id, Conversation.user_id == user_id
    )
    await db.execute(delete(Message).where(Message.conversation_id.in_(owned)))
    result = await db.execute(
        delete(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == user_id
        )
    )
    return result.rowcount > 0  # type: ignore[attr-defined]


async def history(db: AsyncSession, conversation_id: uuid.UUID) -> list[Message]:
    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at, Message.id)
    )
    return list((await db.scalars(stmt)).all())


async def add_message(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    role: str,
    content: str,
    attachments: list[dict[str, Any]] | None = None,
) -> Message:
    msg = Message(
        conversation_id=conversation_id, role=role, content=content, attachments=attachments or []
    )
    db.add(msg)
    await db.execute(
        update(Conversation).where(Conversation.id == conversation_id).values(updated_at=utcnow())
    )
    await db.flush()
    return msg


async def delete_messages(db: AsyncSession, ids: list[uuid.UUID]) -> None:
    if ids:
        await db.execute(delete(Message).where(Message.id.in_(ids)))
