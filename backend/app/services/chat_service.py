"""Chat orchestration: load history -> save user message -> stream Claude -> save reply."""

import asyncio
import base64
import logging
import uuid
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.security import AuthUser
from app.models import Message, Profile, Project, UploadedFile, UserSettings
from app.repositories import conversations as repo
from app.repositories import workspace as ws
from app.schemas.chat import ChatRequest
from app.services.ai.claude_client import Usage, stream_reply
from app.services.ai.modes import LENGTH_HINTS, mode_instructions
from app.services.storage import Storage, StorageError

logger = logging.getLogger(__name__)

MAX_HISTORY_MESSAGES = 40
MAX_DOC_CHARS_PER_FILE = 120_000

Content = str | list[dict[str, Any]]


class ConversationNotFoundError(Exception):
    pass


class ChatRequestError(Exception):
    """A user-safe problem with the request (bad attachment, nothing to regenerate...)."""


@dataclass
class PreparedTurn:
    conversation_id: uuid.UUID
    title: str
    is_new: bool
    mode: str
    user_id: uuid.UUID
    history: list[dict[str, Any]]
    system: str = ""
    user_message_id: uuid.UUID | None = None
    removed_message_ids: list[uuid.UUID] = field(default_factory=list)


def make_title(text: str) -> str:
    t = " ".join(text.split())
    return t if len(t) <= 60 else t[:60].rstrip() + "…"


def _as_blocks(content: Content) -> list[dict[str, Any]]:
    return [{"type": "text", "text": content}] if isinstance(content, str) else content


def build_history(
    messages: list[Message], expand: Callable[[Message], Content] | None = None
) -> list[dict[str, Any]]:
    """Recent turns as Claude messages: starts with a user turn, roles alternate."""
    recent = messages[-MAX_HISTORY_MESSAGES:]
    out: list[dict[str, Any]] = []
    for m in recent:
        if not out and m.role != "user":
            continue
        content: Content = expand(m) if expand else m.content
        if out and out[-1]["role"] == m.role:
            # e.g. an earlier reply failed and was never saved: merge the two user turns.
            prev = out[-1]["content"]
            if isinstance(prev, str) and isinstance(content, str):
                out[-1]["content"] = prev + "\n\n" + content
            else:
                out[-1]["content"] = _as_blocks(prev) + _as_blocks(content)
        else:
            out.append({"role": m.role, "content": content})
    return out


def _document_block(f: UploadedFile) -> dict[str, Any]:
    text = f.extracted_text or "(No text could be extracted from this file.)"
    if len(text) > MAX_DOC_CHARS_PER_FILE:
        text = text[:MAX_DOC_CHARS_PER_FILE] + "\n…(truncated)"
    return {
        "type": "text",
        "text": f'<document name="{f.filename}">\n{text}\n</document>',
    }


async def _expander(
    db: AsyncSession,
    user: AuthUser,
    messages: list[Message],
    storage: Storage | None,
) -> Callable[[Message], Content]:
    """Turn stored attachments into Claude content blocks.

    Documents are inlined as text everywhere. Images are only sent for the latest user message
    (older ones become a short placeholder) to keep requests small.
    """
    ids: list[uuid.UUID] = []
    for m in messages:
        for a in m.attachments or []:
            try:
                ids.append(uuid.UUID(str(a["id"])))
            except (KeyError, ValueError):
                continue
    files = {f.id: f for f in await ws.get_files(db, user.id, ids)}

    last_user = next((m for m in reversed(messages) if m.role == "user"), None)
    images: dict[uuid.UUID, str] = {}
    if last_user is not None and storage is not None:
        for a in last_user.attachments or []:
            f = files.get(uuid.UUID(str(a.get("id"))))
            if f is not None and f.kind == "image":
                try:
                    data = await storage.download(user, f.storage_path)
                except StorageError as e:
                    raise ChatRequestError(str(e)) from e
                images[f.id] = base64.standard_b64encode(data).decode("ascii")

    def expand(m: Message) -> Content:
        attachments = m.attachments or []
        if m.role != "user" or not attachments:
            return m.content
        blocks: list[dict[str, Any]] = []
        for a in attachments:
            f = files.get(uuid.UUID(str(a.get("id"))))
            if f is None:
                note = f"[Attachment '{a.get('filename')}' was deleted]"
                blocks.append({"type": "text", "text": note})
            elif f.kind == "document":
                blocks.append(_document_block(f))
            elif f.id in images:
                blocks.append(
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": f.content_type,
                            "data": images[f.id],
                        },
                    }
                )
            else:
                blocks.append({"type": "text", "text": f"[Earlier image: {f.filename}]"})
        blocks.append({"type": "text", "text": m.content or "(See the attached files.)"})
        return blocks

    return expand


def build_system(
    mode: str,
    profile: Profile | None,
    settings: UserSettings | None,
    project: Project | None,
) -> str:
    parts = [mode_instructions(mode)]
    about: list[str] = []
    if profile is not None:
        if profile.display_name:
            about.append(f"Name: {profile.display_name}")
        if profile.course:
            about.append(f"Course: {profile.course}")
        if profile.institution:
            about.append(f"Institution: {profile.institution}")
        if profile.skill_level:
            about.append(f"Self-reported skill level: {profile.skill_level}")
        if profile.skills:
            about.append(f"Skills: {profile.skills}")
        if profile.interests:
            about.append(f"Interests: {profile.interests}")
    if settings is not None:
        about.append(f"Explain at a {settings.explanation_level} level.")
        about.append(LENGTH_HINTS.get(settings.response_length, ""))
        if settings.preferred_language:
            about.append(
                f"Preferred programming language when none is specified: "
                f"{settings.preferred_language}."
            )
    if about:
        parts.append("About the student (use it to personalise answers):\n" + "\n".join(about))
    if project is not None:
        parts.append(
            "This chat belongs to the student's project:\n"
            f"Title: {project.title}\nStatus: {project.status}\n"
            f"Tech stack: {project.tech_stack or 'not decided'}\n"
            f"Description: {project.description or '(none)'}\n"
            f"Notes: {project.notes[:4000] if project.notes else '(none)'}"
        )
    return "\n\n".join(p for p in parts if p)


def _attachment_meta(files: list[UploadedFile]) -> list[dict[str, Any]]:
    return [{"id": str(f.id), "filename": f.filename, "kind": f.kind} for f in files]


async def prepare_turn(
    db: AsyncSession,
    user: AuthUser,
    req: ChatRequest,
    storage: Storage | None = None,
) -> PreparedTurn:
    files = await ws.get_files(db, user.id, req.attachment_ids)
    if len(files) != len(set(req.attachment_ids)):
        raise ChatRequestError("One of the attached files was not found.")
    if any(f.kind == "image" for f in files) and storage is None:
        raise ChatRequestError("Image attachments need file storage to be configured.")

    removed: list[uuid.UUID] = []
    user_message_id: uuid.UUID | None = None

    if req.conversation_id is None:
        if req.regenerate or req.edit_message_id:
            raise ChatRequestError("Nothing to regenerate in a new chat.")
        project = None
        if req.project_id is not None:
            project = await ws.get_project(db, user.id, req.project_id)
            if project is None:
                raise ChatRequestError("Project not found.")
        title_source = req.message or (files[0].filename if files else "New chat")
        conv = await repo.create(
            db, user.id, make_title(title_source), mode=req.mode, project_id=req.project_id
        )
        is_new = True
    else:
        found = await repo.get_for_user(db, user.id, req.conversation_id)
        if found is None:
            raise ConversationNotFoundError
        conv, is_new = found, False
        if conv.mode != req.mode:
            conv.mode = req.mode

    existing = await repo.history(db, conv.id) if not is_new else []

    if req.regenerate:
        last_user_idx = max((i for i, m in enumerate(existing) if m.role == "user"), default=-1)
        if last_user_idx < 0:
            raise ChatRequestError("There's no message to regenerate a reply for.")
        removed = [m.id for m in existing[last_user_idx + 1 :]]
        user_message_id = existing[last_user_idx].id
    elif req.edit_message_id is not None:
        idx = next((i for i, m in enumerate(existing) if m.id == req.edit_message_id), -1)
        if idx < 0 or existing[idx].role != "user":
            raise ChatRequestError("That message can't be edited.")
        removed = [m.id for m in existing[idx:]]
    if removed:
        await repo.delete_messages(db, removed)

    if not req.regenerate:
        msg = await repo.add_message(db, conv.id, "user", req.message, _attachment_meta(files))
        user_message_id = msg.id

    await db.commit()

    messages = await repo.history(db, conv.id)
    expand = await _expander(db, user, messages, storage)
    history = build_history(messages, expand)

    project = await ws.get_project(db, user.id, conv.project_id) if conv.project_id else None
    system = build_system(
        conv.mode,
        await ws.find_profile(db, user.id),
        await ws.find_settings(db, user.id),
        project,
    )
    return PreparedTurn(
        conversation_id=conv.id,
        title=conv.title,
        is_new=is_new,
        mode=conv.mode,
        user_id=user.id,
        history=history,
        system=system,
        user_message_id=user_message_id,
        removed_message_ids=removed,
    )


async def _save_reply(
    sm: async_sessionmaker[AsyncSession], turn: PreparedTurn, text: str, usage: Usage
) -> uuid.UUID | None:
    async with sm() as db:
        msg_id: uuid.UUID | None = None
        if text:
            msg = await repo.add_message(db, turn.conversation_id, "assistant", text)
            msg_id = msg.id
        if usage.model:
            await ws.record_usage(
                db,
                turn.user_id,
                f"chat:{turn.mode}",
                usage.model,
                usage.input_tokens,
                usage.output_tokens,
                usage.cache_read_tokens,
            )
        await db.commit()
        return msg_id


async def stream_and_save(
    sm: async_sessionmaker[AsyncSession], turn: PreparedTurn
) -> AsyncIterator[str]:
    """Yield reply chunks. Whatever was generated is saved, even if the client disconnects."""
    parts: list[str] = []
    usage = Usage()
    try:
        async for chunk in stream_reply(turn.history, system=turn.system, usage=usage):
            parts.append(chunk)
            yield chunk
    finally:
        reply = "".join(parts).strip()
        if reply or usage.model:
            try:
                # Shield so a client disconnect (task cancellation) doesn't abort the save.
                await asyncio.shield(_save_reply(sm, turn, reply, usage))
            except Exception:
                logger.exception("Failed to save assistant reply")
