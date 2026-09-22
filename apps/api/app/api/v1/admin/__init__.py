from __future__ import annotations

from fastapi import APIRouter

from . import auth, media, profile, projects, skills

router = APIRouter(prefix="/admin", tags=["admin"])
router.include_router(auth.router)
router.include_router(projects.router)
router.include_router(skills.router)
router.include_router(media.router)
router.include_router(profile.router)
