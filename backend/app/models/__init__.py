"""SQLAlchemy models. Import every model here so Alembic autogenerate can see it."""

from app.models.conversation import Conversation, Message
from app.models.workspace import (
    Profile,
    Project,
    Quiz,
    QuizQuestion,
    Roadmap,
    UploadedFile,
    UsageRecord,
    UserSettings,
)

__all__ = [
    "Conversation",
    "Message",
    "Profile",
    "Project",
    "Quiz",
    "QuizQuestion",
    "Roadmap",
    "UploadedFile",
    "UsageRecord",
    "UserSettings",
]
