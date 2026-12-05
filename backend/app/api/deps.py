"""Shared FastAPI dependencies."""

from dataclasses import replace
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.security import AuthError, AuthNotConfiguredError, AuthUser, verify_access_token
from app.db.session import get_db, get_sessionmaker

bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[AsyncSession, Depends(get_db)]
SessionMaker = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]


async def get_current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> AuthUser:
    if creds is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Not signed in.", {"WWW-Authenticate": "Bearer"}
        )
    try:
        user = await verify_access_token(creds.credentials)
        return replace(user, token=creds.credentials)
    except AuthNotConfiguredError as e:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Sign-in is not configured on the server."
        ) from e
    except AuthError as e:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, str(e), {"WWW-Authenticate": "Bearer"}
        ) from e


CurrentUser = Annotated[AuthUser, Depends(get_current_user)]
