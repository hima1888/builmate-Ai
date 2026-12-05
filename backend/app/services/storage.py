"""Supabase Storage, called with the signed-in user's own access token.

The bucket is private and its policies only allow each user into their own `<user_id>/` folder,
so the backend never needs the service-role key.
"""

import logging
from typing import Protocol
from urllib.parse import quote

import httpx

from app.core.config import get_settings
from app.core.security import AuthUser

logger = logging.getLogger(__name__)


class StorageError(Exception):
    """A user-safe storage failure."""


class Storage(Protocol):
    async def upload(self, user: AuthUser, path: str, data: bytes, content_type: str) -> None: ...
    async def download(self, user: AuthUser, path: str) -> bytes: ...
    async def delete(self, user: AuthUser, path: str) -> None: ...


class SupabaseStorage:
    def __init__(self, base_url: str, publishable_key: str, bucket: str) -> None:
        self.base = f"{base_url.rstrip('/')}/storage/v1"
        self.key = publishable_key
        self.bucket = bucket

    def _headers(self, user: AuthUser) -> dict[str, str]:
        if not user.token:
            raise StorageError("Missing access token for storage.")
        return {"Authorization": f"Bearer {user.token}", "apikey": self.key}

    def _object_url(self, path: str, *, authenticated: bool = False) -> str:
        prefix = "object/authenticated" if authenticated else "object"
        return f"{self.base}/{prefix}/{self.bucket}/{quote(path)}"

    async def upload(self, user: AuthUser, path: str, data: bytes, content_type: str) -> None:
        headers = {**self._headers(user), "Content-Type": content_type, "x-upsert": "false"}
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                res = await client.post(self._object_url(path), content=data, headers=headers)
        except httpx.HTTPError as e:
            logger.error("Storage upload failed: %s", e)
            raise StorageError("Could not reach file storage. Please try again.") from e
        if res.status_code >= 400:
            logger.error("Storage upload rejected %s: %s", res.status_code, res.text[:300])
            if res.status_code == 404 or "Bucket not found" in res.text:
                raise StorageError(
                    "The 'uploads' storage bucket is missing. Run the database migrations or "
                    "create it in Supabase (see README)."
                )
            if res.status_code in (401, 403):
                raise StorageError(
                    "File storage refused the upload. Check the storage policies (see README)."
                )
            raise StorageError("File storage rejected the upload.")

    async def download(self, user: AuthUser, path: str) -> bytes:
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                res = await client.get(
                    self._object_url(path, authenticated=True), headers=self._headers(user)
                )
        except httpx.HTTPError as e:
            raise StorageError("Could not reach file storage.") from e
        if res.status_code >= 400:
            logger.error("Storage download failed %s: %s", res.status_code, res.text[:300])
            raise StorageError("Could not load the attached file from storage.")
        return res.content

    async def delete(self, user: AuthUser, path: str) -> None:
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                res = await client.request(
                    "DELETE",
                    f"{self.base}/object/{self.bucket}",
                    json={"prefixes": [path]},
                    headers=self._headers(user),
                )
        except httpx.HTTPError as e:
            raise StorageError("Could not reach file storage.") from e
        if res.status_code >= 400:
            logger.error("Storage delete failed %s: %s", res.status_code, res.text[:300])
            raise StorageError("Could not delete the file from storage.")


class StorageNotConfiguredError(Exception):
    pass


def get_storage() -> Storage:
    """FastAPI dependency (overridden in tests)."""
    s = get_settings()
    if not s.supabase_url or not s.supabase_publishable_key:
        raise StorageNotConfiguredError(
            "File uploads need SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env."
        )
    return SupabaseStorage(s.supabase_url, s.supabase_publishable_key, s.supabase_storage_bucket)
