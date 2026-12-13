from fastapi import APIRouter

from app.api.v1 import admin, chat, ecosystem, graph, health, metrics_route, profile, projects, threads

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(ecosystem.router)
api_router.include_router(metrics_route.router)
api_router.include_router(projects.router)
api_router.include_router(profile.router)
api_router.include_router(graph.router)
api_router.include_router(chat.router)
api_router.include_router(threads.router)
api_router.include_router(admin.router)
