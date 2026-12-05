import asyncio
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.rate_limit import UploadLimit
from app.models import UploadedFile
from app.repositories import workspace as ws
from app.schemas.workspace import FileOut
from app.services.file_processing import FileRejectedError, process_upload
from app.services.storage import Storage, StorageError, get_storage

router = APIRouter()

StorageDep = Annotated[Storage, Depends(get_storage)]


def _out(f: UploadedFile, warning: str | None = None) -> FileOut:
    out = FileOut.model_validate(f)
    out.has_text = bool(f.extracted_text)
    out.warning = warning
    return out


@router.post("", response_model=FileOut, status_code=status.HTTP_201_CREATED)
async def upload_file(
    user: CurrentUser,
    db: DbSession,
    storage: StorageDep,
    _: UploadLimit,
    file: Annotated[UploadFile, File()],
    project_id: Annotated[uuid.UUID | None, Form()] = None,
) -> FileOut:
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    # Read one byte past the limit so oversized files are rejected without loading them fully.
    data = await file.read(max_bytes + 1)
    if project_id is not None and await ws.get_project(db, user.id, project_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found.")
    try:
        processed = await asyncio.to_thread(
            process_upload, file.filename or "file", data, max_bytes
        )
    except FileRejectedError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e

    file_id = uuid.uuid4()
    path = f"{user.id}/{file_id}/{processed.filename}"
    try:
        await storage.upload(user, path, data, processed.content_type)
    except StorageError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e

    row = UploadedFile(
        id=file_id,
        user_id=user.id,
        project_id=project_id,
        filename=processed.filename,
        content_type=processed.content_type,
        size_bytes=len(data),
        kind=processed.kind,
        storage_path=path,
        extracted_text=processed.text,
        page_count=processed.page_count,
    )
    db.add(row)
    await db.commit()
    return _out(row, processed.warning)


@router.get("", response_model=list[FileOut])
async def list_files(
    user: CurrentUser, db: DbSession, project_id: uuid.UUID | None = None
) -> list[FileOut]:
    return [_out(f) for f in await ws.list_files(db, user.id, project_id)]


@router.get("/{file_id}", response_model=FileOut)
async def get_file(file_id: uuid.UUID, user: CurrentUser, db: DbSession) -> FileOut:
    f = await ws.get_file(db, user.id, file_id)
    if f is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found.")
    return _out(f)


@router.get("/{file_id}/content")
async def download_file(
    file_id: uuid.UUID, user: CurrentUser, db: DbSession, storage: StorageDep
) -> Response:
    f = await ws.get_file(db, user.id, file_id)
    if f is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found.")
    try:
        data = await storage.download(user, f.storage_path)
    except StorageError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e
    return Response(
        content=data,
        media_type=f.content_type,
        headers={
            "Content-Disposition": f'inline; filename="{f.filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=300",
        },
    )


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_file(
    file_id: uuid.UUID, user: CurrentUser, db: DbSession, storage: StorageDep
) -> Response:
    f = await ws.get_file(db, user.id, file_id)
    if f is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found.")
    try:
        await storage.delete(user, f.storage_path)
    except StorageError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e
    await ws.delete_file(db, user.id, file_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
