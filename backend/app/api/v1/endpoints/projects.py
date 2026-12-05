import uuid

from fastapi import APIRouter, HTTPException, Response, status

from app.api.deps import CurrentUser, DbSession
from app.repositories import workspace as ws
from app.schemas.workspace import ProjectCreate, ProjectDetail, ProjectOut, ProjectUpdate

router = APIRouter()


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Project not found.")


@router.get("", response_model=list[ProjectOut])
async def list_projects(user: CurrentUser, db: DbSession):  # type: ignore[no-untyped-def]
    return await ws.list_projects(db, user.id)


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
async def create_project(body: ProjectCreate, user: CurrentUser, db: DbSession):  # type: ignore[no-untyped-def]
    data = body.model_dump()
    data["title"] = data["title"].strip()
    project = await ws.create_project(db, user.id, **data)
    await db.commit()
    return project


@router.get("/{project_id}", response_model=ProjectDetail)
async def get_project(project_id: uuid.UUID, user: CurrentUser, db: DbSession) -> ProjectDetail:
    project = await ws.get_project(db, user.id, project_id)
    if project is None:
        raise _not_found()
    counts = await ws.project_counts(db, project.id)
    return ProjectDetail(
        **ProjectOut.model_validate(project).model_dump(),
        conversation_count=counts["conversations"],
        file_count=counts["files"],
    )


@router.patch("/{project_id}", response_model=ProjectOut)
async def update_project(  # type: ignore[no-untyped-def]
    project_id: uuid.UUID, body: ProjectUpdate, user: CurrentUser, db: DbSession
):
    project = await ws.get_project(db, user.id, project_id)
    if project is None:
        raise _not_found()
    await ws.update_project(project, **body.model_dump(exclude_none=True))
    await db.commit()
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(project_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Response:
    """Deletes the project only. Its chats, files and quizzes are kept and unlinked."""
    if not await ws.delete_project(db, user.id, project_id):
        raise _not_found()
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
