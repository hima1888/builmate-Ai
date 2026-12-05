import uuid
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.common import UTCDateTime
from app.services.ai.modes import Mode


class ChatRequest(BaseModel):
    """Send one user message. Omit conversation_id to start a new conversation.

    - regenerate: drop the last reply and generate it again (no new message).
    - edit_message_id: replace that user message (and everything after it) with `message`.
    """

    message: str = Field(default="", max_length=20_000)
    conversation_id: uuid.UUID | None = None
    mode: Mode = "general"
    project_id: uuid.UUID | None = None
    attachment_ids: list[uuid.UUID] = Field(default_factory=list, max_length=5)
    regenerate: bool = False
    edit_message_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def check(self) -> "ChatRequest":
        if self.regenerate:
            if self.conversation_id is None:
                raise ValueError("regenerate needs a conversation_id")
            if self.edit_message_id is not None:
                raise ValueError("use either regenerate or edit_message_id")
        elif not self.message.strip() and not self.attachment_ids:
            raise ValueError("message must not be empty")
        if self.edit_message_id is not None and self.conversation_id is None:
            raise ValueError("edit_message_id needs a conversation_id")
        return self


class Attachment(BaseModel):
    id: uuid.UUID
    filename: str
    kind: Literal["document", "image"]


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: Literal["user", "assistant"]
    content: str
    attachments: list[dict[str, Any]] = []
    created_at: UTCDateTime


class ConversationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    mode: str
    project_id: uuid.UUID | None
    created_at: UTCDateTime
    updated_at: UTCDateTime


class ConversationDetail(ConversationSummary):
    messages: list[MessageOut]


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    project_id: uuid.UUID | None = None
    # Set to true together with project_id=null to unlink the chat from its project.
    clear_project: bool = False


# Kept for backwards compatibility with the first API version.
ConversationRename = ConversationUpdate
