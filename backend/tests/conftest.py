import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

import app.models  # noqa: F401
from app.api.deps import get_current_user
from app.api.v1.endpoints.chat import optional_storage
from app.core.rate_limit import limiter
from app.core.security import AuthUser
from app.db.base import Base
from app.db.session import get_sessionmaker
from app.main import app
from app.services import chat_service
from app.services.ai.claude_client import Usage
from app.services.storage import get_storage

USER_A = AuthUser(id=uuid.UUID("11111111-1111-1111-1111-111111111111"), email="a@example.com")
USER_B = AuthUser(id=uuid.UUID("22222222-2222-2222-2222-222222222222"), email="b@example.com")


@pytest.fixture
def sessionmaker(tmp_path) -> Iterator[async_sessionmaker[AsyncSession]]:  # type: ignore[no-untyped-def]
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'test.db'}")

    async def setup() -> None:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(setup())
    yield async_sessionmaker(engine, expire_on_commit=False)
    asyncio.run(engine.dispose())


class FakeClaude:
    """Replaces the Claude call; records the history and system prompt it was given."""

    def __init__(self) -> None:
        self.calls: list[list[dict[str, Any]]] = []
        self.systems: list[str] = []
        self.reply = ["Hello", ", student!"]

    async def __call__(
        self, messages: list[dict[str, Any]], *, system: str = "", usage: Usage | None = None
    ) -> AsyncIterator[str]:
        self.calls.append(messages)
        self.systems.append(system)
        for part in self.reply:
            yield part
        if usage is not None:
            usage.model = "fake-model"
            usage.input_tokens += 10
            usage.output_tokens += 5


class FakeStorage:
    """In-memory stand-in for Supabase Storage that enforces the per-user folder rule."""

    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}

    def _check(self, user: AuthUser, path: str) -> None:
        assert path.startswith(f"{user.id}/"), "storage path outside the user's folder"

    async def upload(self, user: AuthUser, path: str, data: bytes, content_type: str) -> None:
        self._check(user, path)
        self.objects[path] = data

    async def download(self, user: AuthUser, path: str) -> bytes:
        self._check(user, path)
        return self.objects[path]

    async def delete(self, user: AuthUser, path: str) -> None:
        self._check(user, path)
        self.objects.pop(path, None)


@pytest.fixture
def fake_claude(monkeypatch) -> FakeClaude:  # type: ignore[no-untyped-def]
    fake = FakeClaude()
    monkeypatch.setattr(chat_service, "stream_reply", fake)
    return fake


@pytest.fixture
def storage() -> FakeStorage:
    return FakeStorage()


@pytest.fixture(autouse=True)
def _reset_rate_limits() -> Iterator[None]:
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def as_user(sessionmaker, storage):  # type: ignore[no-untyped-def]
    """Returns a function that gives a TestClient signed in as the given user."""
    app.dependency_overrides[get_sessionmaker] = lambda: sessionmaker
    app.dependency_overrides[get_storage] = lambda: storage
    app.dependency_overrides[optional_storage] = lambda: storage
    current = {"user": USER_A}
    app.dependency_overrides[get_current_user] = lambda: current["user"]
    client = TestClient(app)

    def _as(user: AuthUser) -> TestClient:
        current["user"] = user
        return client

    yield _as
    app.dependency_overrides.clear()
