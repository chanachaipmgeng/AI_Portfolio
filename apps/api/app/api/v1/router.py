from fastapi import APIRouter

from app.api.v1 import admin, chat, graph, health, projects

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(projects.router)
api_router.include_router(graph.router)
api_router.include_router(chat.router)
api_router.include_router(admin.router)
