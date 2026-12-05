from collections.abc import AsyncIterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings


class DatabaseNotConfiguredError(RuntimeError):
    pass


@lru_cache
def get_engine() -> AsyncEngine:
    url = get_settings().database_url
    if not url:
        raise DatabaseNotConfiguredError(
            "DATABASE_URL is not set. Add your Supabase connection string to backend/.env."
        )
    connect_args: dict = {}
    if url.startswith("postgresql+asyncpg"):
        # Supabase's pooler (port 6543) runs in transaction mode, which needs the
        # prepared-statement cache off.
        connect_args["statement_cache_size"] = 0
    return create_async_engine(url, pool_pre_ping=True, connect_args=connect_args)


@lru_cache
def _sessionmaker() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    """FastAPI dependency (overridable in tests)."""
    return _sessionmaker()


async def get_db(
    sm: Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)],
) -> AsyncIterator[AsyncSession]:
    async with sm() as session:
        yield session
