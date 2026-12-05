from fastapi import APIRouter

from app.api.v1.endpoints import (
    chat,
    conversations,
    files,
    health,
    me,
    projects,
    quizzes,
    roadmaps,
)

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(me.router, prefix="/me", tags=["me"])
api_router.include_router(chat.router, prefix="/chat", tags=["chat"])
api_router.include_router(conversations.router, prefix="/conversations", tags=["conversations"])
api_router.include_router(projects.router, prefix="/projects", tags=["projects"])
api_router.include_router(files.router, prefix="/files", tags=["files"])
api_router.include_router(quizzes.router, prefix="/quizzes", tags=["quizzes"])
api_router.include_router(roadmaps.router, prefix="/roadmaps", tags=["roadmaps"])
